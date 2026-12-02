-- =============================================================================
-- HostelSync — database schema, security and business logic
-- -----------------------------------------------------------------------------
-- Run this ONCE in the Supabase SQL editor (or with `supabase db push`).
-- It creates:
--   * enums, tables, indexes and constraints
--   * a `private` schema with helper/trigger functions (not exposed over the API)
--   * public RPC functions for every state-changing workflow
--   * Row Level Security policies on every table
--   * Storage buckets + storage policies for evidence / complaint photos
--   * Realtime publication for notifications, cleaning tasks and complaints
--
-- Security model in one paragraph:
--   Every table has RLS enabled. Reads are scoped by hostel and by role.
--   Simple CRUD that only wardens perform (rooms, notices, blocks, assets) is
--   done directly through RLS-protected tables. Every workflow that changes a
--   status (cleaning, complaints, allocations, staff provisioning) goes through
--   SECURITY DEFINER functions that validate the caller, the current state and
--   the requested transition. Guard triggers reject attempts by API users to
--   change protected columns directly (role, status, occupancy, ...). Guard
--   triggers detect "API user" via current_user in ('authenticated','anon'),
--   which cannot be spoofed by a client; trusted functions run as the owner.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
create type public.user_role         as enum ('resident', 'warden', 'staff');
create type public.account_status    as enum ('active', 'suspended');
create type public.room_type         as enum ('single', 'double', 'triple', 'quad', 'dormitory');
create type public.room_status       as enum ('active', 'maintenance', 'inactive');
create type public.allocation_status as enum ('active', 'ended');
create type public.cleaning_status   as enum (
  'scheduled', 'in_progress', 'awaiting_verification', 'verified',
  'disputed', 'reclean_scheduled', 'cancelled'
);
create type public.complaint_category as enum (
  'plumbing', 'electrical', 'carpentry', 'cleaning', 'internet', 'pest_control', 'other'
);
create type public.complaint_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.complaint_status   as enum (
  'submitted', 'reviewed', 'assigned', 'in_progress', 'resolved', 'closed'
);
create type public.notice_audience   as enum ('everyone', 'residents', 'staff');
create type public.notice_category   as enum ('general', 'maintenance', 'cleaning', 'events', 'rules', 'urgent');
create type public.notification_type as enum ('info', 'success', 'warning', 'urgent');
create type public.staff_shift       as enum ('morning', 'afternoon', 'evening', 'night');
create type public.employment_status as enum ('active', 'on_leave', 'inactive');
create type public.asset_condition   as enum ('good', 'fair', 'needs_repair', 'missing');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked');
create type public.evidence_kind     as enum ('staff_evidence', 'dispute_evidence');

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

-- Hostels -----------------------------------------------------------------------
create table public.hostels (
  id           uuid primary key default gen_random_uuid(),
  hostel_name  text not null check (char_length(hostel_name) between 2 and 120),
  hostel_code  text not null unique check (hostel_code ~ '^[A-Z0-9-]{2,16}$'),
  address      text check (char_length(address) <= 300),
  warden_id    uuid,                      -- FK added after profiles exists
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Blocks ------------------------------------------------------------------------
create table public.blocks (
  id          uuid primary key default gen_random_uuid(),
  hostel_id   uuid not null references public.hostels(id) on delete cascade,
  block_name  text not null check (char_length(block_name) between 1 and 60),
  block_code  text not null check (block_code ~ '^[A-Z0-9-]{1,10}$'),
  created_at  timestamptz not null default now(),
  unique (hostel_id, block_code),
  unique (id, hostel_id)                  -- target for composite FKs
);

-- Rooms -------------------------------------------------------------------------
create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  hostel_id    uuid not null references public.hostels(id) on delete restrict,
  block_id     uuid not null,
  room_number  text not null check (room_number ~ '^[A-Za-z0-9-]{1,12}$'),
  floor        smallint not null default 0 check (floor between -2 and 200),
  room_type    public.room_type not null default 'double',
  capacity     smallint not null check (capacity between 1 and 20),
  occupancy    smallint not null default 0,
  status       public.room_status not null default 'active',
  notes        text check (char_length(notes) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (hostel_id, room_number),
  unique (id, hostel_id),
  constraint rooms_block_same_hostel foreign key (block_id, hostel_id)
    references public.blocks(id, hostel_id) on delete restrict,
  constraint rooms_occupancy_within_capacity check (occupancy >= 0 and occupancy <= capacity)
);

-- Profiles (1:1 with auth.users) -------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 1 and 120),
  email            text not null,
  phone            text check (phone ~ '^[0-9+() -]{7,20}$'),
  roll_number      text check (char_length(roll_number) between 1 and 40),
  role             public.user_role not null default 'resident',
  hostel_id        uuid references public.hostels(id) on delete set null,
  room_id          uuid references public.rooms(id) on delete set null,   -- maintained by allocation RPCs
  requested_block  text check (char_length(requested_block) <= 40),       -- self-reported at signup
  requested_room   text check (char_length(requested_room) <= 20),        -- self-reported at signup
  avatar_url       text check (char_length(avatar_url) <= 500),
  account_status   public.account_status not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index profiles_roll_number_per_hostel
  on public.profiles (hostel_id, lower(roll_number)) where roll_number is not null;
create index profiles_hostel_role_idx on public.profiles (hostel_id, role);
create index profiles_room_idx on public.profiles (room_id);

alter table public.hostels
  add constraint hostels_warden_fk foreign key (warden_id) references public.profiles(id) on delete set null;

-- Staff profiles ----------------------------------------------------------------
create table public.staff_profiles (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null unique references public.profiles(id) on delete cascade,
  hostel_id          uuid not null references public.hostels(id) on delete cascade,
  shift              public.staff_shift not null default 'morning',
  assigned_block_id  uuid references public.blocks(id) on delete set null,
  employment_status  public.employment_status not null default 'active',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index staff_profiles_hostel_idx on public.staff_profiles (hostel_id);

-- Staff invitations (how staff accounts are provisioned) --------------------------
create table public.staff_invitations (
  id                 uuid primary key default gen_random_uuid(),
  hostel_id          uuid not null references public.hostels(id) on delete cascade,
  email              text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name          text not null check (char_length(full_name) between 1 and 120),
  shift              public.staff_shift not null default 'morning',
  assigned_block_id  uuid references public.blocks(id) on delete set null,
  status             public.invitation_status not null default 'pending',
  invited_by         uuid references public.profiles(id) on delete set null,
  accepted_by        uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  accepted_at        timestamptz
);
create unique index staff_invitations_one_pending_per_email
  on public.staff_invitations (email) where status = 'pending';
create index staff_invitations_hostel_idx on public.staff_invitations (hostel_id, status);

-- Room allocations ----------------------------------------------------------------
create table public.room_allocations (
  id               uuid primary key default gen_random_uuid(),
  resident_id      uuid not null references public.profiles(id) on delete cascade,
  room_id          uuid not null references public.rooms(id) on delete restrict,
  hostel_id        uuid not null references public.hostels(id) on delete cascade,
  allocation_date  date not null default current_date,
  vacating_date    date,
  status           public.allocation_status not null default 'active',
  allocated_by     uuid references public.profiles(id) on delete set null,
  notes            text check (char_length(notes) <= 500),
  created_at       timestamptz not null default now(),
  check (vacating_date is null or vacating_date >= allocation_date),
  check ((status = 'ended') = (vacating_date is not null))
);
create unique index room_allocations_one_active_per_resident
  on public.room_allocations (resident_id) where status = 'active';
create index room_allocations_room_idx on public.room_allocations (room_id, status);
create index room_allocations_hostel_idx on public.room_allocations (hostel_id, status);

-- Room assets (fixtures inventory shown in the Room Assets dialog) ----------------
create table public.room_assets (
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null,
  hostel_id          uuid not null,
  name               text not null check (char_length(name) between 2 and 100),
  asset_code         text check (char_length(asset_code) <= 40),
  quantity           smallint not null default 1 check (quantity between 1 and 50),
  condition          public.asset_condition not null default 'good',
  last_inspected_at  date,
  notes              text check (char_length(notes) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint room_assets_room_same_hostel foreign key (room_id, hostel_id)
    references public.rooms(id, hostel_id) on delete cascade
);
create index room_assets_room_idx on public.room_assets (room_id);

-- Cleaning tasks ----------------------------------------------------------------
create sequence public.cleaning_task_code_seq start 1001;
create table public.cleaning_tasks (
  id                   uuid primary key default gen_random_uuid(),
  task_code            text not null unique default ('CLN-' || nextval('public.cleaning_task_code_seq')),
  hostel_id            uuid not null references public.hostels(id) on delete cascade,
  room_id              uuid not null references public.rooms(id) on delete restrict,
  resident_id          uuid references public.profiles(id) on delete set null,   -- optional: resident who requested it
  assigned_staff_id    uuid references public.profiles(id) on delete set null,
  service_type         text not null check (char_length(service_type) between 2 and 80),
  scheduled_date       date not null,
  scheduled_time       time,
  status               public.cleaning_status not null default 'scheduled',
  checklist            jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  staff_notes          text check (char_length(staff_notes) <= 1000),
  resident_notes       text check (char_length(resident_notes) <= 1000),
  dispute_reason       text check (char_length(dispute_reason) <= 120),
  dispute_details      text check (char_length(dispute_details) <= 1000),
  warden_notes         text check (char_length(warden_notes) <= 1000),
  reclean_count        smallint not null default 0,
  verification_method  text check (verification_method in ('resident', 'warden_override')),
  verified_by          uuid references public.profiles(id) on delete set null,
  created_by           uuid references public.profiles(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  started_at           timestamptz,
  completed_at         timestamptz,   -- staff submitted for verification
  verified_at          timestamptz
);
create index cleaning_tasks_hostel_status_idx on public.cleaning_tasks (hostel_id, status);
create index cleaning_tasks_room_idx on public.cleaning_tasks (room_id, scheduled_date desc);
create index cleaning_tasks_staff_idx on public.cleaning_tasks (assigned_staff_id, status);
create index cleaning_tasks_date_idx on public.cleaning_tasks (hostel_id, scheduled_date);

-- Cleaning task history (every status transition) ---------------------------------
create table public.cleaning_task_events (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.cleaning_tasks(id) on delete cascade,
  actor_id     uuid references public.profiles(id) on delete set null,
  from_status  public.cleaning_status,
  to_status    public.cleaning_status not null,
  note         text,
  created_at   timestamptz not null default now()
);
create index cleaning_task_events_task_idx on public.cleaning_task_events (task_id, created_at);

-- Cleaning evidence photos (files live in Storage; only the path is stored) ---------
create table public.cleaning_evidence (
  id           uuid primary key default gen_random_uuid(),
  task_id      uuid not null references public.cleaning_tasks(id) on delete cascade,
  uploaded_by  uuid references public.profiles(id) on delete set null,
  photo_path   text not null unique check (char_length(photo_path) <= 300),
  caption      text check (char_length(caption) <= 200),
  kind         public.evidence_kind not null default 'staff_evidence',
  uploaded_at  timestamptz not null default now(),
  check (split_part(photo_path, '/', 1) = task_id::text)
);
create index cleaning_evidence_task_idx on public.cleaning_evidence (task_id);

-- Complaints --------------------------------------------------------------------
create sequence public.complaint_ticket_seq start 1001;
create table public.complaints (
  id               uuid primary key default gen_random_uuid(),
  ticket_number    text not null unique default ('CMP-' || nextval('public.complaint_ticket_seq')),
  hostel_id        uuid not null references public.hostels(id) on delete cascade,
  resident_id      uuid references public.profiles(id) on delete set null,   -- the reporter
  room_id          uuid references public.rooms(id) on delete set null,
  category         public.complaint_category not null,
  title            text not null check (char_length(title) between 4 and 120),
  description      text not null check (char_length(description) between 10 and 2000),
  priority         public.complaint_priority not null default 'medium',
  status           public.complaint_status not null default 'submitted',
  assigned_to      uuid references public.profiles(id) on delete set null,
  resolution_note  text check (char_length(resolution_note) <= 1000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  resolved_at      timestamptz
);
create index complaints_hostel_status_idx on public.complaints (hostel_id, status);
create index complaints_resident_idx on public.complaints (resident_id, created_at desc);
create index complaints_assignee_idx on public.complaints (assigned_to, status);

create table public.complaint_updates (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  updated_by    uuid references public.profiles(id) on delete set null,
  status        public.complaint_status,           -- null = comment only
  message       text check (char_length(message) <= 1000),
  created_at    timestamptz not null default now()
);
create index complaint_updates_complaint_idx on public.complaint_updates (complaint_id, created_at);

create table public.complaint_attachments (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  uploaded_by   uuid references public.profiles(id) on delete set null,
  photo_path    text not null unique check (char_length(photo_path) <= 300),
  uploaded_at   timestamptz not null default now(),
  check (split_part(photo_path, '/', 1) = complaint_id::text)
);
create index complaint_attachments_complaint_idx on public.complaint_attachments (complaint_id);

-- Notices -----------------------------------------------------------------------
create table public.notices (
  id            uuid primary key default gen_random_uuid(),
  hostel_id     uuid not null references public.hostels(id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 150),
  content       text not null check (char_length(content) between 3 and 5000),
  category      public.notice_category not null default 'general',
  audience      public.notice_audience not null default 'everyone',
  is_pinned     boolean not null default false,
  created_by    uuid references public.profiles(id) on delete set null,
  published_at  timestamptz not null default now(),
  expires_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (expires_at is null or expires_at > published_at)
);
create index notices_hostel_idx on public.notices (hostel_id, is_pinned desc, published_at desc);

-- Notifications -----------------------------------------------------------------
create table public.notifications (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles(id) on delete cascade,
  title                text not null check (char_length(title) <= 150),
  message              text not null check (char_length(message) <= 500),
  type                 public.notification_type not null default 'info',
  related_entity_type  text check (related_entity_type in
                         ('cleaning_task', 'complaint', 'notice', 'room_allocation', 'staff')),
  related_entity_id    uuid,
  dedupe_key           text,
  read_at              timestamptz,
  created_at           timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- Audit log ---------------------------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  hostel_id    uuid references public.hostels(id) on delete cascade,
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_hostel_idx on public.audit_logs (hostel_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. Private helper functions
-- -----------------------------------------------------------------------------

-- Current user's role (null when suspended or unknown) — used by RLS.
create or replace function private.app_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.account_status = 'active'
$$;

create or replace function private.app_hostel_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.hostel_id from public.profiles p
  where p.id = auth.uid() and p.account_status = 'active'
$$;

create or replace function private.app_room_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.room_id from public.profiles p
  where p.id = auth.uid() and p.account_status = 'active' and p.role = 'resident'
$$;

create or replace function private.is_hostel_warden(p_hostel uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'warden' and p.account_status = 'active'
      and p.hostel_id = p_hostel
  )
$$;

create or replace function private.is_hostel_member(p_hostel uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active' and p.hostel_id = p_hostel
  )
$$;

-- True when the statement comes straight from an API client (not a trusted function).
create or replace function private.is_api_caller()
returns boolean language sql stable as $$
  select current_user in ('authenticated', 'anon')
$$;

create or replace function private.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create or replace function private.can_view_cleaning_task(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cleaning_tasks t
    where t.id = p_task and (
      private.is_hostel_warden(t.hostel_id)
      or (t.assigned_staff_id = auth.uid() and private.app_role() = 'staff')
      or (private.app_role() = 'resident' and (t.room_id = private.app_room_id() or t.resident_id = auth.uid()))
    )
  )
$$;

create or replace function private.can_view_complaint(p_complaint uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.complaints c
    where c.id = p_complaint and private.app_role() is not null and (
      private.is_hostel_warden(c.hostel_id)
      or c.resident_id = auth.uid()
      or c.assigned_to = auth.uid()
    )
  )
$$;

-- Who may upload a photo into a cleaning task folder right now?
create or replace function private.can_upload_cleaning_evidence(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cleaning_tasks t
    where t.id = p_task and (
      (t.assigned_staff_id = auth.uid() and private.app_role() = 'staff' and t.status = 'in_progress')
      or (private.app_role() = 'resident' and t.room_id = private.app_room_id()
          and t.status = 'awaiting_verification')
    )
  )
$$;

create or replace function private.can_upload_complaint_photo(p_complaint uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.complaints c
    where c.id = p_complaint and private.app_role() is not null
      and c.status not in ('resolved', 'closed')
      and (c.resident_id = auth.uid() or private.is_hostel_warden(c.hostel_id) or c.assigned_to = auth.uid())
  )
$$;

-- Notification helpers ----------------------------------------------------------
create or replace function private.notify_user(
  p_user uuid, p_title text, p_message text, p_type public.notification_type,
  p_entity_type text, p_entity_id uuid, p_dedupe text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, title, message, type, related_entity_type, related_entity_id, dedupe_key)
  values (p_user, left(p_title, 150), left(p_message, 500), p_type, p_entity_type, p_entity_id, p_dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create or replace function private.notify_hostel_role(
  p_hostel uuid, p_role public.user_role, p_title text, p_message text,
  p_type public.notification_type, p_entity_type text, p_entity_id uuid,
  p_dedupe text default null, p_exclude uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.profiles
           where hostel_id = p_hostel and role = p_role and account_status = 'active'
             and id is distinct from p_exclude loop
    perform private.notify_user(r.id, p_title, p_message, p_type, p_entity_type, p_entity_id, p_dedupe);
  end loop;
end $$;

create or replace function private.notify_room_residents(
  p_room uuid, p_title text, p_message text, p_type public.notification_type,
  p_entity_type text, p_entity_id uuid, p_dedupe text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.profiles
           where room_id = p_room and role = 'resident' and account_status = 'active' loop
    perform private.notify_user(r.id, p_title, p_message, p_type, p_entity_type, p_entity_id, p_dedupe);
  end loop;
end $$;

create or replace function private.log_audit(
  p_hostel uuid, p_action text, p_entity_type text, p_entity_id uuid, p_details jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (hostel_id, actor_id, action, entity_type, entity_id, details)
  values (p_hostel, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- Generic updated_at trigger ----------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger hostels_updated_at   before update on public.hostels   for each row execute function private.set_updated_at();
create trigger rooms_updated_at     before update on public.rooms     for each row execute function private.set_updated_at();
create trigger profiles_updated_at  before update on public.profiles  for each row execute function private.set_updated_at();
create trigger staff_profiles_updated_at before update on public.staff_profiles for each row execute function private.set_updated_at();
create trigger room_assets_updated_at before update on public.room_assets for each row execute function private.set_updated_at();
create trigger cleaning_tasks_updated_at before update on public.cleaning_tasks for each row execute function private.set_updated_at();
create trigger complaints_updated_at before update on public.complaints for each row execute function private.set_updated_at();
create trigger notices_updated_at   before update on public.notices   for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. New-user provisioning (runs when someone signs up through Supabase Auth)
-- -----------------------------------------------------------------------------
-- The role is NEVER read from user-supplied metadata. Everyone becomes a
-- resident, unless a warden has created a pending staff invitation for that
-- exact e-mail address. Keep "Confirm email" enabled in Supabase Auth so an
-- invitation can only be claimed by the owner of the mailbox.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  inv      public.staff_invitations%rowtype;
  v_hostel uuid;
  v_phone  text := nullif(trim(meta->>'phone'), '');
  v_roll   text := nullif(trim(meta->>'roll_number'), '');
  v_name   text := coalesce(nullif(trim(meta->>'full_name'), ''), split_part(new.email, '@', 1));
begin
  select * into inv from public.staff_invitations
  where email = lower(new.email) and status = 'pending'
  order by created_at desc limit 1;

  if v_phone is not null and v_phone !~ '^[0-9+() -]{7,20}$' then v_phone := null; end if;

  if inv.id is not null then
    insert into public.profiles (id, full_name, email, phone, role, hostel_id)
    values (new.id, left(coalesce(nullif(trim(meta->>'full_name'), ''), inv.full_name), 120),
            lower(new.email), v_phone, 'staff', inv.hostel_id);

    insert into public.staff_profiles (user_id, hostel_id, shift, assigned_block_id)
    values (new.id, inv.hostel_id, inv.shift, inv.assigned_block_id);

    update public.staff_invitations
       set status = 'accepted', accepted_by = new.id, accepted_at = now()
     where id = inv.id;

    insert into public.audit_logs (hostel_id, actor_id, action, entity_type, entity_id, details)
    values (inv.hostel_id, new.id, 'staff.invitation_accepted', 'staff', new.id,
            jsonb_build_object('email', lower(new.email)));
    perform private.notify_hostel_role(inv.hostel_id, 'warden', 'Staff account activated',
      left(coalesce(inv.full_name, new.email), 80) || ' accepted their invitation and can now be assigned tasks.',
      'success', 'staff', new.id);
  else
    v_hostel := private.try_uuid(meta->>'hostel_id');
    if v_hostel is not null and not exists (select 1 from public.hostels where id = v_hostel) then
      v_hostel := null;
    end if;
    -- A duplicate roll number in the same hostel should not block sign-up.
    if v_roll is not null and exists (
      select 1 from public.profiles where hostel_id = v_hostel and lower(roll_number) = lower(v_roll)
    ) then
      v_roll := null;
    end if;

    insert into public.profiles (id, full_name, email, phone, roll_number, role, hostel_id,
                                 requested_block, requested_room)
    values (new.id, left(v_name, 120), lower(new.email), v_phone, left(v_roll, 40), 'resident', v_hostel,
            left(nullif(trim(meta->>'requested_block'), ''), 40),
            left(nullif(trim(meta->>'requested_room'), ''), 20));

    if v_hostel is not null then
      perform private.notify_hostel_role(v_hostel, 'warden', 'New resident registered',
        left(v_name, 80) || coalesce(' requested room ' || left(nullif(trim(meta->>'requested_room'), ''), 20), '')
        || '. Allocate a room to activate their cleaning schedule.',
        'info', 'room_allocation', new.id);
    end if;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profiles.email in sync when a user changes e-mail through Auth.
create or replace function private.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- 5. Guard triggers (block direct edits of protected columns by API users)
-- -----------------------------------------------------------------------------
create or replace function private.guard_profile_update()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() then
    if new.id is distinct from old.id
       or new.role is distinct from old.role
       or new.hostel_id is distinct from old.hostel_id
       or new.room_id is distinct from old.room_id
       or new.account_status is distinct from old.account_status
       or new.email is distinct from old.email
       or new.created_at is distinct from old.created_at then
      raise exception 'You are not allowed to change role, hostel, room, e-mail or account status'
        using errcode = '42501';
    end if;
    -- Once a room is allocated, the self-reported request is no longer editable.
    if old.room_id is not null and (new.requested_room is distinct from old.requested_room
                                    or new.requested_block is distinct from old.requested_block) then
      raise exception 'Room requests cannot be changed after allocation' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.guard_profile_update();

create or replace function private.guard_room_write()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() then
    if tg_op = 'INSERT' then
      new.occupancy := 0;
    elsif new.occupancy is distinct from old.occupancy or new.hostel_id is distinct from old.hostel_id then
      raise exception 'Occupancy is managed through room allocations' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger rooms_guard before insert or update on public.rooms
  for each row execute function private.guard_room_write();

create or replace function private.guard_staff_profile_update()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() and
     (new.user_id is distinct from old.user_id or new.hostel_id is distinct from old.hostel_id) then
    raise exception 'Staff owner and hostel cannot be changed' using errcode = '42501';
  end if;
  if new.assigned_block_id is not null and not exists (
    select 1 from public.blocks b where b.id = new.assigned_block_id and b.hostel_id = new.hostel_id
  ) then
    raise exception 'Block does not belong to this hostel';
  end if;
  return new;
end $$;
create trigger staff_profiles_guard before update on public.staff_profiles
  for each row execute function private.guard_staff_profile_update();

-- Notifications: owners may only toggle read_at.
create or replace function private.guard_notification_update()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() and (
       new.user_id is distinct from old.user_id or new.title is distinct from old.title
       or new.message is distinct from old.message or new.type is distinct from old.type
       or new.related_entity_id is distinct from old.related_entity_id
       or new.related_entity_type is distinct from old.related_entity_type
       or new.created_at is distinct from old.created_at or new.dedupe_key is distinct from old.dedupe_key) then
    raise exception 'Only the read state of a notification can be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger notifications_guard before update on public.notifications
  for each row execute function private.guard_notification_update();

-- Notices: hostel and author are fixed by the server.
create or replace function private.prepare_notice()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
      new.created_at := now();
      if new.published_at is null or new.published_at < now() - interval '5 minutes' then
        new.published_at := now();
      end if;
    else
      new.created_by := old.created_by;
      new.hostel_id  := old.hostel_id;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end $$;
create trigger notices_prepare before insert or update on public.notices
  for each row execute function private.prepare_notice();

create or replace function private.after_notice_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_audit(new.hostel_id, 'notice.published', 'notice', new.id,
                            jsonb_build_object('title', new.title, 'audience', new.audience));
  if new.published_at <= now() + interval '1 minute' then
    if new.audience in ('everyone', 'residents') then
      perform private.notify_hostel_role(new.hostel_id, 'resident', 'New notice: ' || new.title,
        left(new.content, 160), case when new.category = 'urgent' then 'urgent' else 'info' end::public.notification_type,
        'notice', new.id, 'notice:' || new.id);
    end if;
    if new.audience in ('everyone', 'staff') then
      perform private.notify_hostel_role(new.hostel_id, 'staff', 'New notice: ' || new.title,
        left(new.content, 160), case when new.category = 'urgent' then 'urgent' else 'info' end::public.notification_type,
        'notice', new.id, 'notice:' || new.id);
    end if;
  end if;
  return null;
end $$;
create trigger notices_after_insert after insert on public.notices
  for each row execute function private.after_notice_insert();

create or replace function private.after_notice_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_audit(old.hostel_id, 'notice.deleted', 'notice', old.id, jsonb_build_object('title', old.title));
  return null;
end $$;
create trigger notices_after_delete after delete on public.notices
  for each row execute function private.after_notice_delete();

-- Rooms audit
create or replace function private.after_room_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_audit(new.hostel_id, 'room.created', 'room', new.id, jsonb_build_object('room', new.room_number));
  elsif tg_op = 'DELETE' then
    perform private.log_audit(old.hostel_id, 'room.deleted', 'room', old.id, jsonb_build_object('room', old.room_number));
  elsif new.capacity is distinct from old.capacity or new.status is distinct from old.status
        or new.room_type is distinct from old.room_type then
    perform private.log_audit(new.hostel_id, 'room.updated', 'room', new.id,
      jsonb_build_object('room', new.room_number, 'capacity', new.capacity, 'status', new.status));
  end if;
  return null;
end $$;
create trigger rooms_after_change after insert or update or delete on public.rooms
  for each row execute function private.after_room_change();

-- Room assets: hostel is derived from the room.
create or replace function private.prepare_room_asset()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select r.hostel_id into new.hostel_id from public.rooms r where r.id = new.room_id;
  return new;
end $$;
create trigger room_assets_prepare before insert or update on public.room_assets
  for each row execute function private.prepare_room_asset();

-- -----------------------------------------------------------------------------
-- 6. Cleaning task triggers
-- -----------------------------------------------------------------------------
create or replace function private.default_checklist(p_service text)
returns jsonb language sql immutable as $$
  select jsonb_agg(jsonb_build_object('id', 'c' || ord, 'label', label, 'done', false) order by ord)
  from unnest(case
    when p_service ilike '%bathroom%' then array[
      'Scrub floor and walls', 'Clean and disinfect toilet', 'Sanitise washbasin and taps',
      'Polish mirror and fittings', 'Empty bins and replace liners']
    when p_service ilike '%deep%' or p_service ilike '%full%' then array[
      'Sweep and wet-mop floor with disinfectant', 'Dust fans, ledges and window sills',
      'Wipe and sanitise desks and wardrobes', 'Clean balcony and washbasin',
      'Empty bins and replace liners', 'Clear cobwebs and corners']
    else array[
      'Sweep and wet-mop floor', 'Empty bins and replace liners',
      'Wipe desks and window sills', 'Clean balcony washbasin']
  end) with ordinality as t(label, ord)
$$;

-- Normalise any client-supplied checklist into [{id,label,done}] (max 15 items).
create or replace function private.normalize_checklist(p jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', 'c' || ord,
           'label', left(trim(item->>'label'), 120),
           'done', false) order by ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end)
       with ordinality as t(item, ord)
  where ord <= 15 and coalesce(trim(item->>'label'), '') <> ''
$$;

create or replace function private.prepare_cleaning_task()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into v_room from public.rooms where id = new.room_id;
    if v_room.id is null then raise exception 'Room not found'; end if;
    new.hostel_id := v_room.hostel_id;
    if v_room.status = 'inactive' then raise exception 'Room % is inactive', v_room.room_number; end if;
  end if;

  if new.assigned_staff_id is not null
     and (tg_op = 'INSERT' or new.assigned_staff_id is distinct from old.assigned_staff_id) then
    if not exists (
      select 1 from public.profiles p
      join public.staff_profiles s on s.user_id = p.id
      where p.id = new.assigned_staff_id and p.role = 'staff' and p.account_status = 'active'
        and p.hostel_id = new.hostel_id and s.employment_status = 'active'
    ) then
      raise exception 'Assigned staff member must be active staff in this hostel';
    end if;
  end if;
  return new;
end $$;
create trigger cleaning_tasks_prepare before insert or update on public.cleaning_tasks
  for each row execute function private.prepare_cleaning_task();

-- Invoker-rights guard: what an API user may change directly.
create or replace function private.guard_cleaning_task()
returns trigger language plpgsql as $$
begin
  if not private.is_api_caller() then return new; end if;

  if tg_op = 'INSERT' then
    new.status := 'scheduled';
    new.created_by := auth.uid();
    new.created_at := now();
    new.started_at := null; new.completed_at := null; new.verified_at := null;
    new.verified_by := null; new.verification_method := null;
    new.dispute_reason := null; new.dispute_details := null; new.resident_notes := null;
    new.staff_notes := null; new.reclean_count := 0;
    new.checklist := case when jsonb_array_length(coalesce(new.checklist, '[]'::jsonb)) = 0
                          then private.default_checklist(new.service_type)
                          else private.normalize_checklist(new.checklist) end;
    if new.scheduled_date < current_date - 1 then
      raise exception 'Cleaning cannot be scheduled in the past';
    end if;
    return new;
  end if;

  -- UPDATE by a warden (RLS already limits UPDATE to wardens of the hostel)
  if new.status is distinct from old.status
     or new.task_code is distinct from old.task_code
     or new.hostel_id is distinct from old.hostel_id
     or new.room_id is distinct from old.room_id
     or new.created_by is distinct from old.created_by
     or new.started_at is distinct from old.started_at
     or new.completed_at is distinct from old.completed_at
     or new.verified_at is distinct from old.verified_at
     or new.verified_by is distinct from old.verified_by
     or new.verification_method is distinct from old.verification_method
     or new.dispute_reason is distinct from old.dispute_reason
     or new.dispute_details is distinct from old.dispute_details
     or new.resident_notes is distinct from old.resident_notes
     or new.staff_notes is distinct from old.staff_notes
     or new.reclean_count is distinct from old.reclean_count then
    raise exception 'Use the workflow actions to change task status' using errcode = '42501';
  end if;
  if old.status not in ('scheduled', 'reclean_scheduled', 'in_progress') and (
       new.assigned_staff_id is distinct from old.assigned_staff_id
       or new.scheduled_date is distinct from old.scheduled_date
       or new.scheduled_time is distinct from old.scheduled_time
       or new.service_type is distinct from old.service_type
       or new.checklist is distinct from old.checklist) then
    raise exception 'Only open tasks can be rescheduled or reassigned';
  end if;
  if new.checklist is distinct from old.checklist then
    if old.status = 'in_progress' then
      raise exception 'The checklist cannot be changed while cleaning is in progress';
    end if;
    new.checklist := private.normalize_checklist(new.checklist);
  end if;
  return new;
end $$;
create trigger cleaning_tasks_guard before insert or update on public.cleaning_tasks
  for each row execute function private.guard_cleaning_task();

create or replace function private.after_cleaning_task_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_room text;
  v_note text := nullif(current_setting('hostelsync.event_note', true), '');
begin
  select room_number into v_room from public.rooms where id = new.room_id;

  if tg_op = 'INSERT' then
    insert into public.cleaning_task_events (task_id, actor_id, from_status, to_status, note)
    values (new.id, auth.uid(), null, new.status, 'Task created');
    perform private.log_audit(new.hostel_id, 'cleaning.created', 'cleaning_task', new.id,
      jsonb_build_object('task', new.task_code, 'room', v_room, 'date', new.scheduled_date));
    perform private.notify_user(new.assigned_staff_id, 'New cleaning task: Room ' || v_room,
      new.service_type || ' on ' || to_char(new.scheduled_date, 'DD Mon') ||
      coalesce(' at ' || to_char(new.scheduled_time, 'HH12:MI AM'), '') || ' (' || new.task_code || ').',
      'info', 'cleaning_task', new.id, 'task-assigned:' || new.id || ':' || new.assigned_staff_id);
    return null;
  end if;

  if new.assigned_staff_id is distinct from old.assigned_staff_id and new.assigned_staff_id is not null then
    perform private.notify_user(new.assigned_staff_id, 'Cleaning task assigned: Room ' || v_room,
      new.service_type || ' on ' || to_char(new.scheduled_date, 'DD Mon') || ' (' || new.task_code || ').',
      'info', 'cleaning_task', new.id, 'task-assigned:' || new.id || ':' || new.assigned_staff_id || ':' || new.reclean_count);
    perform private.log_audit(new.hostel_id, 'cleaning.reassigned', 'cleaning_task', new.id,
      jsonb_build_object('task', new.task_code, 'from', old.assigned_staff_id, 'to', new.assigned_staff_id));
    if old.assigned_staff_id is not null and old.status <> 'disputed' then
      perform private.notify_user(old.assigned_staff_id, 'Task reassigned: Room ' || v_room,
        new.task_code || ' has been reassigned to another staff member.', 'info', 'cleaning_task', new.id);
    end if;
  end if;

  if new.status is distinct from old.status then
    insert into public.cleaning_task_events (task_id, actor_id, from_status, to_status, note)
    values (new.id, auth.uid(), old.status, new.status, v_note);

    perform private.log_audit(new.hostel_id, 'cleaning.' || new.status::text, 'cleaning_task', new.id,
      jsonb_build_object('task', new.task_code, 'room', v_room, 'from', old.status));

    case new.status
      when 'awaiting_verification' then
        perform private.notify_room_residents(new.room_id, 'Cleaning completed — please verify',
          'Room ' || v_room || ' was cleaned (' || new.service_type || '). Review the evidence and confirm or raise a dispute.',
          'warning', 'cleaning_task', new.id, 'verify:' || new.id || ':' || new.reclean_count);
      when 'verified' then
        perform private.notify_user(new.assigned_staff_id, 'Cleaning verified: Room ' || v_room,
          new.task_code || case when new.verification_method = 'warden_override'
                                then ' was signed off by the warden.' else ' was verified by the resident.' end,
          'success', 'cleaning_task', new.id, 'verified:' || new.id);
        if old.status = 'disputed' then
          perform private.notify_room_residents(new.room_id, 'Dispute closed: Room ' || v_room,
            'The warden reviewed your dispute on ' || new.task_code || ' and closed it' ||
            coalesce(': ' || left(v_note, 200), '.'), 'info', 'cleaning_task', new.id, 'dispute-closed:' || new.id);
        end if;
      when 'disputed' then
        perform private.notify_hostel_role(new.hostel_id, 'warden', 'Cleaning disputed: Room ' || v_room,
          coalesce(new.dispute_reason, 'Quality issue') || ' — ' || new.task_code || ' needs your decision.',
          'urgent', 'cleaning_task', new.id, 'disputed:' || new.id || ':' || new.reclean_count);
        perform private.notify_user(new.assigned_staff_id, 'Cleaning disputed: Room ' || v_room,
          'The resident disputed ' || new.task_code || ': ' || coalesce(new.dispute_reason, 'quality issue') || '.',
          'warning', 'cleaning_task', new.id, 'disputed:' || new.id || ':' || new.reclean_count);
      when 'reclean_scheduled' then
        perform private.notify_user(new.assigned_staff_id, 'Re-clean scheduled: Room ' || v_room,
          new.task_code || ' must be cleaned again on ' || to_char(new.scheduled_date, 'DD Mon') || '.',
          'urgent', 'cleaning_task', new.id, 'reclean:' || new.id || ':' || new.reclean_count);
        perform private.notify_room_residents(new.room_id, 'Re-clean scheduled',
          'Your dispute on ' || new.task_code || ' was accepted. Room ' || v_room || ' will be cleaned again on '
          || to_char(new.scheduled_date, 'DD Mon') || '.', 'info', 'cleaning_task', new.id,
          'reclean-res:' || new.id || ':' || new.reclean_count);
      when 'cancelled' then
        perform private.notify_user(new.assigned_staff_id, 'Task cancelled: Room ' || v_room,
          new.task_code || ' was cancelled by the warden.', 'info', 'cleaning_task', new.id, 'cancelled:' || new.id);
      else null;
    end case;
  end if;
  return null;
end $$;
create trigger cleaning_tasks_after_change after insert or update on public.cleaning_tasks
  for each row execute function private.after_cleaning_task_change();

-- -----------------------------------------------------------------------------
-- 7. Complaint triggers
-- -----------------------------------------------------------------------------
-- Invoker rights on purpose: it must see the caller's current_user.
create or replace function private.prepare_complaint()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_role   public.user_role := private.app_role();
  v_hostel uuid := private.app_hostel_id();
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;  -- trusted caller (seed/admin)
  if v_role is null or v_hostel is null then
    raise exception 'Your account is not linked to a hostel yet' using errcode = '42501';
  end if;
  new.resident_id := auth.uid();
  new.hostel_id   := v_hostel;
  new.status      := 'submitted';
  new.assigned_to := null;
  new.resolved_at := null;
  new.resolution_note := null;
  new.created_at  := now();
  if v_role = 'resident' then
    new.room_id := private.app_room_id();      -- residents can only report for their own room
  elsif new.room_id is not null and not exists (
    select 1 from public.rooms r where r.id = new.room_id and r.hostel_id = v_hostel) then
    raise exception 'Room is not in your hostel';
  end if;
  return new;
end $$;
create trigger complaints_prepare before insert on public.complaints
  for each row execute function private.prepare_complaint();

create or replace function private.after_complaint_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_room text;
begin
  select room_number into v_room from public.rooms where id = new.room_id;
  insert into public.complaint_updates (complaint_id, updated_by, status, message)
  values (new.id, new.resident_id, 'submitted', 'Complaint submitted');
  perform private.log_audit(new.hostel_id, 'complaint.submitted', 'complaint', new.id,
    jsonb_build_object('ticket', new.ticket_number, 'category', new.category, 'priority', new.priority));
  perform private.notify_hostel_role(new.hostel_id, 'warden',
    'New complaint ' || new.ticket_number || coalesce(' · Room ' || v_room, ''),
    new.title, case when new.priority in ('high', 'urgent') then 'urgent' else 'info' end::public.notification_type,
    'complaint', new.id, 'complaint-new:' || new.id);
  perform private.notify_user(new.resident_id, 'Complaint received: ' || new.ticket_number,
    'We have logged "' || left(new.title, 80) || '". You will be notified as it progresses.',
    'success', 'complaint', new.id, 'complaint-ack:' || new.id);
  return null;
end $$;
create trigger complaints_after_insert after insert on public.complaints
  for each row execute function private.after_complaint_insert();

-- Evidence / attachment uploader is always the caller.
create or replace function private.stamp_uploader()
returns trigger language plpgsql as $$
begin
  if private.is_api_caller() then
    new.uploaded_by := auth.uid();
  end if;
  return new;
end $$;
create trigger cleaning_evidence_stamp before insert on public.cleaning_evidence
  for each row execute function private.stamp_uploader();
create trigger complaint_attachments_stamp before insert on public.complaint_attachments
  for each row execute function private.stamp_uploader();

-- =============================================================================
-- 8. Public RPC functions (callable with supabase.rpc)
-- =============================================================================

-- Helper: raise unless the caller is an active warden; returns their hostel.
create or replace function private.require_warden()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  if private.app_role() is distinct from 'warden' then
    raise exception 'Only wardens can perform this action' using errcode = '42501';
  end if;
  v := private.app_hostel_id();
  if v is null then raise exception 'Your warden account is not linked to a hostel' using errcode = '42501'; end if;
  return v;
end $$;

-- Hostel list for the sign-up form (no private data).
create or replace function public.list_signup_hostels()
returns table (id uuid, hostel_name text, hostel_code text, blocks jsonb)
language sql stable security definer set search_path = '' as $$
  select h.id, h.hostel_name, h.hostel_code,
         coalesce((select jsonb_agg(jsonb_build_object('code', b.block_code, 'name', b.block_name) order by b.block_code)
                   from public.blocks b where b.hostel_id = h.id), '[]'::jsonb)
  from public.hostels h order by h.hostel_name
$$;

-- Names/roles of wardens & staff visible to members of the same hostel.
-- Wardens additionally see residents and phone numbers.
create or replace function public.get_hostel_directory()
returns table (id uuid, full_name text, role public.user_role, avatar_url text, phone text, room_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, p.avatar_url,
         case when private.app_role() = 'warden' or p.role = 'warden' then p.phone end,
         case when private.app_role() = 'warden' then p.room_id end
  from public.profiles p
  where private.app_role() is not null
    and p.hostel_id = private.app_hostel_id()
    and (p.role in ('warden', 'staff') or private.app_role() = 'warden' or p.id = auth.uid())
  order by p.role, p.full_name
$$;

-- ---- Room allocation ----------------------------------------------------------
create or replace function public.allocate_room(
  p_resident uuid, p_room uuid, p_allocation_date date default current_date, p_notes text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_hostel   uuid := private.require_warden();
  v_room     public.rooms%rowtype;
  v_resident public.profiles%rowtype;
  v_current  public.room_allocations%rowtype;
  v_id       uuid;
begin
  select * into v_resident from public.profiles where id = p_resident for update;
  if v_resident.id is null or v_resident.role <> 'resident' then
    raise exception 'Only resident accounts can be allocated rooms';
  end if;
  if v_resident.hostel_id is not null and v_resident.hostel_id <> v_hostel then
    raise exception 'This resident belongs to another hostel';
  end if;

  select * into v_room from public.rooms where id = p_room for update;
  if v_room.id is null or v_room.hostel_id <> v_hostel then raise exception 'Room not found in your hostel'; end if;
  if v_room.status <> 'active' then raise exception 'Room % is not open for allocation (%).', v_room.room_number, v_room.status; end if;

  select * into v_current from public.room_allocations where resident_id = p_resident and status = 'active' for update;
  if v_current.room_id = p_room then raise exception 'Resident is already allocated to room %', v_room.room_number; end if;
  if v_room.occupancy >= v_room.capacity then
    raise exception 'Room % is at full capacity (%/%)', v_room.room_number, v_room.occupancy, v_room.capacity;
  end if;

  if v_current.id is not null then
    update public.room_allocations
       set status = 'ended', vacating_date = greatest(coalesce(p_allocation_date, current_date), allocation_date)
     where id = v_current.id;
    update public.rooms set occupancy = occupancy - 1 where id = v_current.room_id;
  end if;

  insert into public.room_allocations (resident_id, room_id, hostel_id, allocation_date, allocated_by, notes)
  values (p_resident, p_room, v_hostel, coalesce(p_allocation_date, current_date), auth.uid(), left(p_notes, 500))
  returning id into v_id;

  update public.rooms set occupancy = occupancy + 1 where id = p_room;
  update public.profiles set room_id = p_room, hostel_id = v_hostel where id = p_resident;

  perform private.log_audit(v_hostel, case when v_current.id is null then 'allocation.created' else 'allocation.changed' end,
    'room_allocation', v_id, jsonb_build_object('resident', v_resident.full_name, 'room', v_room.room_number));
  perform private.notify_user(p_resident, 'Room allocated: ' || v_room.room_number,
    'You have been allocated room ' || v_room.room_number || '. Your cleaning schedule is now active.',
    'success', 'room_allocation', v_id);
  return v_id;
end $$;

create or replace function public.vacate_room(
  p_resident uuid, p_vacating_date date default current_date, p_notes text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  v_alloc  public.room_allocations%rowtype;
begin
  select * into v_alloc from public.room_allocations
  where resident_id = p_resident and status = 'active' and hostel_id = v_hostel for update;
  if v_alloc.id is null then raise exception 'Resident has no active allocation'; end if;

  update public.room_allocations
     set status = 'ended',
         vacating_date = greatest(coalesce(p_vacating_date, current_date), allocation_date),
         notes = coalesce(left(p_notes, 500), notes)
   where id = v_alloc.id;
  update public.rooms set occupancy = occupancy - 1 where id = v_alloc.room_id;
  update public.profiles set room_id = null where id = p_resident;
  perform private.log_audit(v_hostel, 'allocation.ended', 'room_allocation', v_alloc.id, '{}'::jsonb);
  perform private.notify_user(p_resident, 'Room allocation ended',
    'Your room allocation has been closed by the warden.', 'info', 'room_allocation', v_alloc.id);
end $$;

-- ---- Staff provisioning ---------------------------------------------------------
create or replace function public.invite_staff(
  p_email text, p_full_name text, p_shift public.staff_shift default 'morning', p_block uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  v_email  text := lower(trim(p_email));
  v_id     uuid;
begin
  if exists (select 1 from public.profiles where email = v_email) then
    raise exception 'An account with this e-mail already exists. Use "Promote existing account" instead.';
  end if;
  if p_block is not null and not exists (select 1 from public.blocks where id = p_block and hostel_id = v_hostel) then
    raise exception 'Block not found in your hostel';
  end if;
  update public.staff_invitations set status = 'revoked' where email = v_email and status = 'pending';
  insert into public.staff_invitations (hostel_id, email, full_name, shift, assigned_block_id, invited_by)
  values (v_hostel, v_email, trim(p_full_name), p_shift, p_block, auth.uid())
  returning id into v_id;
  perform private.log_audit(v_hostel, 'staff.invited', 'staff', v_id, jsonb_build_object('email', v_email));
  return v_id;
end $$;

create or replace function public.revoke_staff_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hostel uuid := private.require_warden();
begin
  update public.staff_invitations set status = 'revoked'
  where id = p_invitation and hostel_id = v_hostel and status = 'pending';
  if not found then raise exception 'Pending invitation not found'; end if;
  perform private.log_audit(v_hostel, 'staff.invitation_revoked', 'staff', p_invitation, '{}'::jsonb);
end $$;

-- Convert an existing resident account (same hostel, no active room) to staff.
create or replace function public.promote_to_staff(
  p_user uuid, p_shift public.staff_shift default 'morning', p_block uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  v_p public.profiles%rowtype;
begin
  select * into v_p from public.profiles where id = p_user for update;
  if v_p.id is null or v_p.role <> 'resident' then raise exception 'Only resident accounts can be promoted'; end if;
  if v_p.hostel_id is distinct from v_hostel then raise exception 'Account is not registered to your hostel'; end if;
  if v_p.room_id is not null then raise exception 'Vacate this resident''s room before converting them to staff'; end if;
  if p_block is not null and not exists (select 1 from public.blocks where id = p_block and hostel_id = v_hostel) then
    raise exception 'Block not found in your hostel';
  end if;
  update public.profiles set role = 'staff' where id = p_user;
  insert into public.staff_profiles (user_id, hostel_id, shift, assigned_block_id)
  values (p_user, v_hostel, p_shift, p_block)
  on conflict (user_id) do update set shift = excluded.shift, assigned_block_id = excluded.assigned_block_id,
                                      employment_status = 'active', hostel_id = excluded.hostel_id;
  perform private.log_audit(v_hostel, 'staff.promoted', 'staff', p_user, jsonb_build_object('name', v_p.full_name));
  perform private.notify_user(p_user, 'You have been added as staff',
    'Your account now has housekeeping staff access. Sign out and back in if menus look out of date.',
    'success', 'staff', p_user);
end $$;

create or replace function public.set_account_status(p_user uuid, p_status public.account_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hostel uuid := private.require_warden(); v_p public.profiles%rowtype;
begin
  select * into v_p from public.profiles where id = p_user;
  if v_p.id is null or v_p.hostel_id is distinct from v_hostel then raise exception 'User not found in your hostel'; end if;
  if v_p.role = 'warden' then raise exception 'Warden accounts are managed by the administrator'; end if;
  update public.profiles set account_status = p_status where id = p_user;
  perform private.log_audit(v_hostel, 'account.' || p_status::text, 'staff', p_user, jsonb_build_object('name', v_p.full_name));
end $$;

-- ---- Cleaning workflow -----------------------------------------------------------
create or replace function private.get_task_for_update(p_task uuid)
returns public.cleaning_tasks language plpgsql security definer set search_path = '' as $$
declare t public.cleaning_tasks%rowtype;
begin
  select * into t from public.cleaning_tasks where id = p_task for update;
  if t.id is null then raise exception 'Cleaning task not found'; end if;
  return t;
end $$;

create or replace function private.require_assigned_staff(t public.cleaning_tasks)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if private.app_role() is distinct from 'staff' or t.assigned_staff_id is distinct from auth.uid() then
    raise exception 'This task is not assigned to you' using errcode = '42501';
  end if;
end $$;

create or replace function private.require_room_resident(t public.cleaning_tasks)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if private.app_role() is distinct from 'resident' or private.app_room_id() is distinct from t.room_id then
    raise exception 'Only residents of this room can do this' using errcode = '42501';
  end if;
end $$;

create or replace function public.start_cleaning_task(p_task uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  perform private.require_assigned_staff(t);
  if t.status not in ('scheduled', 'reclean_scheduled') then
    raise exception 'Task cannot be started from status %', t.status;
  end if;
  perform set_config('hostelsync.event_note', case when t.status = 'reclean_scheduled' then 'Re-clean started' else 'Cleaning started' end, true);
  update public.cleaning_tasks set status = 'in_progress', started_at = now() where id = p_task;
end $$;

-- Staff saves progress: only the "done" flags of existing items and the notes change.
create or replace function public.save_cleaning_progress(p_task uuid, p_done_ids text[], p_staff_notes text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.cleaning_tasks := private.get_task_for_update(p_task);
  v_checklist jsonb;
begin
  perform private.require_assigned_staff(t);
  if t.status <> 'in_progress' then raise exception 'Start the task before updating the checklist'; end if;
  select coalesce(jsonb_agg(item || jsonb_build_object('done', (item->>'id') = any(coalesce(p_done_ids, '{}'))) order by ord), '[]'::jsonb)
    into v_checklist
  from jsonb_array_elements(t.checklist) with ordinality as x(item, ord);
  update public.cleaning_tasks
     set checklist = v_checklist,
         staff_notes = coalesce(left(nullif(trim(p_staff_notes), ''), 1000), staff_notes)
   where id = p_task;
  return v_checklist;
end $$;

create or replace function public.submit_cleaning_task(p_task uuid, p_staff_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  perform private.require_assigned_staff(t);
  if t.status <> 'in_progress' then raise exception 'Only tasks in progress can be submitted'; end if;
  if exists (select 1 from jsonb_array_elements(t.checklist) i where coalesce((i->>'done')::boolean, false) = false) then
    raise exception 'Complete every checklist item before submitting';
  end if;
  if not exists (select 1 from public.cleaning_evidence e
                 where e.task_id = p_task and e.kind = 'staff_evidence'
                   and e.uploaded_at >= coalesce(t.started_at, t.created_at)) then
    raise exception 'Upload at least one evidence photo before submitting';
  end if;
  perform set_config('hostelsync.event_note', coalesce(left(nullif(trim(p_staff_notes), ''), 300), 'Submitted for resident verification'), true);
  update public.cleaning_tasks
     set status = 'awaiting_verification', completed_at = now(),
         staff_notes = coalesce(left(nullif(trim(p_staff_notes), ''), 1000), staff_notes)
   where id = p_task;
end $$;

create or replace function public.verify_cleaning_task(p_task uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  perform private.require_room_resident(t);
  if t.status <> 'awaiting_verification' then raise exception 'This task is not awaiting verification'; end if;
  perform set_config('hostelsync.event_note', coalesce(left(nullif(trim(p_note), ''), 300), 'Verified by resident'), true);
  update public.cleaning_tasks
     set status = 'verified', verified_at = now(), verified_by = auth.uid(), verification_method = 'resident',
         resident_notes = left(nullif(trim(p_note), ''), 1000)
   where id = p_task;
end $$;

create or replace function public.dispute_cleaning_task(p_task uuid, p_reason text, p_details text)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  perform private.require_room_resident(t);
  if t.status <> 'awaiting_verification' then raise exception 'Only tasks awaiting verification can be disputed'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Select a dispute reason'; end if;
  if char_length(trim(coalesce(p_details, ''))) < 10 then raise exception 'Describe the problem in at least 10 characters'; end if;
  perform set_config('hostelsync.event_note', left(trim(p_reason), 120), true);
  update public.cleaning_tasks
     set status = 'disputed', dispute_reason = left(trim(p_reason), 120),
         dispute_details = left(trim(p_details), 1000), resident_notes = left(trim(p_details), 1000)
   where id = p_task;
end $$;

-- Warden resolves a dispute: schedule a re-clean or dismiss (close as verified).
create or replace function public.resolve_cleaning_dispute(
  p_task uuid, p_action text, p_note text default null,
  p_staff uuid default null, p_date date default null, p_time time default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  if t.hostel_id <> v_hostel then raise exception 'Task not found in your hostel'; end if;
  if t.status <> 'disputed' then raise exception 'Task is not disputed'; end if;

  if p_action = 'reclean' then
    perform set_config('hostelsync.event_note', coalesce(left(nullif(trim(p_note), ''), 300), 'Dispute accepted — re-clean scheduled'), true);
    update public.cleaning_tasks
       set status = 'reclean_scheduled',
           assigned_staff_id = coalesce(p_staff, assigned_staff_id),
           scheduled_date = coalesce(p_date, current_date),
           scheduled_time = coalesce(p_time, scheduled_time),
           checklist = (select coalesce(jsonb_agg(i || '{"done": false}'::jsonb order by o), '[]'::jsonb)
                        from jsonb_array_elements(checklist) with ordinality x(i, o)),
           reclean_count = reclean_count + 1,
           started_at = null, completed_at = null,
           warden_notes = coalesce(left(nullif(trim(p_note), ''), 1000), warden_notes)
     where id = p_task;
  elsif p_action = 'dismiss' then
    if char_length(trim(coalesce(p_note, ''))) < 5 then
      raise exception 'Explain why the dispute is being dismissed';
    end if;
    perform set_config('hostelsync.event_note', 'Dispute dismissed: ' || left(trim(p_note), 280), true);
    update public.cleaning_tasks
       set status = 'verified', verified_at = now(), verified_by = auth.uid(),
           verification_method = 'warden_override', warden_notes = left(trim(p_note), 1000)
     where id = p_task;
  else
    raise exception 'Unknown action %', p_action;
  end if;
end $$;

-- Warden sign-off when residents do not respond within 4 hours.
create or replace function public.warden_override_verification(p_task uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  if t.hostel_id <> v_hostel then raise exception 'Task not found in your hostel'; end if;
  if t.status <> 'awaiting_verification' then raise exception 'Task is not awaiting verification'; end if;
  if t.completed_at > now() - interval '4 hours' then
    raise exception 'Residents have 4 hours to respond. You can sign off after %',
      to_char(t.completed_at + interval '4 hours', 'DD Mon HH12:MI AM');
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Add a short note for the audit trail'; end if;
  perform set_config('hostelsync.event_note', 'Warden sign-off (no resident response): ' || left(trim(p_note), 250), true);
  update public.cleaning_tasks
     set status = 'verified', verified_at = now(), verified_by = auth.uid(),
         verification_method = 'warden_override', warden_notes = left(trim(p_note), 1000)
   where id = p_task;
end $$;

create or replace function public.cancel_cleaning_task(p_task uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  t public.cleaning_tasks := private.get_task_for_update(p_task);
begin
  if t.hostel_id <> v_hostel then raise exception 'Task not found in your hostel'; end if;
  if t.status not in ('scheduled', 'reclean_scheduled', 'in_progress') then
    raise exception 'Only open tasks can be cancelled';
  end if;
  perform set_config('hostelsync.event_note', coalesce(left(nullif(trim(p_note), ''), 300), 'Cancelled by warden'), true);
  update public.cleaning_tasks set status = 'cancelled', warden_notes = coalesce(left(nullif(trim(p_note), ''), 1000), warden_notes)
  where id = p_task;
end $$;

create or replace function public.send_verification_reminder(p_task uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  t public.cleaning_tasks%rowtype;
  v_room text;
begin
  select * into t from public.cleaning_tasks where id = p_task;
  if t.id is null or t.hostel_id <> v_hostel then raise exception 'Task not found in your hostel'; end if;
  if t.status <> 'awaiting_verification' then raise exception 'Task is not awaiting verification'; end if;
  select room_number into v_room from public.rooms where id = t.room_id;
  perform private.notify_room_residents(t.room_id, 'Reminder: verify your room cleaning',
    'Room ' || v_room || ' (' || t.task_code || ') is waiting for your confirmation.',
    'warning', 'cleaning_task', t.id, 'remind:' || t.id || ':' || to_char(now(), 'YYYYMMDDHH24'));
  perform private.log_audit(v_hostel, 'cleaning.reminder_sent', 'cleaning_task', t.id, jsonb_build_object('task', t.task_code));
end $$;

-- ---- Complaint workflow ----------------------------------------------------------
create or replace function public.update_complaint(
  p_complaint uuid,
  p_status public.complaint_status default null,
  p_message text default null,
  p_assigned_to uuid default null,
  p_priority public.complaint_priority default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.complaints%rowtype;
  v_role public.user_role := private.app_role();
  v_is_warden boolean;
  v_new_status public.complaint_status;
  v_name text;
begin
  select * into c from public.complaints where id = p_complaint for update;
  if c.id is null then raise exception 'Complaint not found'; end if;
  v_is_warden := private.is_hostel_warden(c.hostel_id);

  if not v_is_warden and not (v_role = 'staff' and c.assigned_to = auth.uid()) then
    raise exception 'You cannot update this complaint' using errcode = '42501';
  end if;
  if c.status in ('resolved', 'closed') and not v_is_warden then
    raise exception 'This complaint is already closed';
  end if;

  v_new_status := coalesce(p_status, c.status);

  if not v_is_warden then
    -- assigned staff: assigned -> in_progress -> resolved only
    if p_assigned_to is not null or p_priority is not null then
      raise exception 'Only wardens can reassign or reprioritise complaints' using errcode = '42501';
    end if;
    if p_status is not null and not (
         (c.status = 'assigned' and p_status = 'in_progress') or
         (c.status = 'in_progress' and p_status = 'resolved')) then
      raise exception 'Invalid status change for staff';
    end if;
  end if;

  if p_assigned_to is not null then
    if not exists (select 1 from public.profiles p where p.id = p_assigned_to and p.role = 'staff'
                   and p.hostel_id = c.hostel_id and p.account_status = 'active') then
      raise exception 'Assignee must be active staff in this hostel';
    end if;
    if p_status is null and c.status in ('submitted', 'reviewed') then v_new_status := 'assigned'; end if;
  end if;
  if v_new_status in ('assigned', 'in_progress') and coalesce(p_assigned_to, c.assigned_to) is null then
    raise exception 'Assign a staff member first';
  end if;
  if v_new_status in ('resolved', 'closed') and char_length(trim(coalesce(p_message, ''))) < 3 then
    raise exception 'Add a resolution note';
  end if;

  update public.complaints
     set status = v_new_status,
         assigned_to = coalesce(p_assigned_to, assigned_to),
         priority = coalesce(p_priority, priority),
         resolved_at = case when v_new_status in ('resolved', 'closed') then coalesce(resolved_at, now())
                            else null end,
         resolution_note = case when v_new_status in ('resolved', 'closed') then left(trim(p_message), 1000)
                                else resolution_note end
   where id = p_complaint;

  if v_new_status is distinct from c.status or nullif(trim(coalesce(p_message, '')), '') is not null
     or p_assigned_to is distinct from null or p_priority is distinct from null then
    if p_assigned_to is not null then
      select full_name into v_name from public.profiles where id = p_assigned_to;
    end if;
    insert into public.complaint_updates (complaint_id, updated_by, status, message)
    values (p_complaint, auth.uid(),
            case when v_new_status is distinct from c.status then v_new_status end,
            left(coalesce(nullif(trim(p_message), ''),
                          case when p_assigned_to is not null then 'Assigned to ' || v_name end,
                          case when p_priority is not null then 'Priority set to ' || p_priority::text end), 1000));
  end if;

  if v_new_status is distinct from c.status then
    perform private.log_audit(c.hostel_id, 'complaint.' || v_new_status::text, 'complaint', c.id,
      jsonb_build_object('ticket', c.ticket_number, 'from', c.status));
    perform private.notify_user(c.resident_id,
      case v_new_status when 'resolved' then 'Complaint resolved: ' when 'closed' then 'Complaint closed: '
                        else 'Complaint update: ' end || c.ticket_number,
      left(c.title, 80) || ' is now ' || replace(v_new_status::text, '_', ' ') ||
        coalesce(' — ' || left(nullif(trim(p_message), ''), 200), '') || '.',
      case when v_new_status = 'resolved' then 'success' else 'info' end::public.notification_type,
      'complaint', c.id, 'complaint-status:' || c.id || ':' || v_new_status::text);
    if not v_is_warden and v_new_status = 'resolved' then
      perform private.notify_hostel_role(c.hostel_id, 'warden', 'Complaint resolved by staff: ' || c.ticket_number,
        left(c.title, 120), 'success', 'complaint', c.id, 'complaint-staff-resolved:' || c.id);
    end if;
  end if;
  if p_assigned_to is not null and p_assigned_to is distinct from c.assigned_to then
    perform private.log_audit(c.hostel_id, 'complaint.assigned', 'complaint', c.id,
      jsonb_build_object('ticket', c.ticket_number, 'assignee', v_name));
    perform private.notify_user(p_assigned_to, 'Maintenance job assigned: ' || c.ticket_number,
      left(c.title, 120), case when coalesce(p_priority, c.priority) in ('high', 'urgent') then 'urgent' else 'info' end::public.notification_type,
      'complaint', c.id, 'complaint-assigned:' || c.id || ':' || p_assigned_to);
  end if;
end $$;

create or replace function public.add_complaint_comment(p_complaint uuid, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.complaints%rowtype;
begin
  select * into c from public.complaints where id = p_complaint;
  if c.id is null or not private.can_view_complaint(p_complaint) then
    raise exception 'Complaint not found' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_message, ''))) < 2 then raise exception 'Message is empty'; end if;
  insert into public.complaint_updates (complaint_id, updated_by, status, message)
  values (p_complaint, auth.uid(), null, left(trim(p_message), 1000));
  if auth.uid() = c.resident_id then
    perform private.notify_hostel_role(c.hostel_id, 'warden', 'New comment on ' || c.ticket_number,
      left(trim(p_message), 200), 'info', 'complaint', c.id);
    perform private.notify_user(c.assigned_to, 'New comment on ' || c.ticket_number,
      left(trim(p_message), 200), 'info', 'complaint', c.id);
  else
    perform private.notify_user(c.resident_id, 'New update on ' || c.ticket_number,
      left(trim(p_message), 200), 'info', 'complaint', c.id);
  end if;
end $$;

-- ---- Notifications ---------------------------------------------------------------
create or replace function public.mark_all_notifications_read()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---- Reports ---------------------------------------------------------------------
create or replace function public.get_hostel_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_hostel uuid := private.require_warden();
  v_result jsonb;
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Invalid date range'; end if;

  with
  r as (select * from public.rooms where hostel_id = v_hostel and status <> 'inactive'),
  t as (select * from public.cleaning_tasks
        where hostel_id = v_hostel and scheduled_date between p_from and p_to and status <> 'cancelled'),
  disputed as (select distinct e.task_id from public.cleaning_task_events e join t on t.id = e.task_id
               where e.to_status = 'disputed'),
  c as (select * from public.complaints
        where hostel_id = v_hostel and created_at >= p_from and created_at < p_to + 1)
  select jsonb_build_object(
    'rooms', (select jsonb_build_object(
        'total', count(*),
        'capacity', coalesce(sum(capacity), 0),
        'occupied_beds', coalesce(sum(occupancy), 0),
        'vacant_rooms', count(*) filter (where occupancy = 0),
        'full_rooms', count(*) filter (where occupancy >= capacity),
        'maintenance', count(*) filter (where status = 'maintenance')) from r),
    'cleaning', (select jsonb_build_object(
        'total', count(*),
        'scheduled', count(*) filter (where status in ('scheduled', 'reclean_scheduled')),
        'in_progress', count(*) filter (where status = 'in_progress'),
        'awaiting_verification', count(*) filter (where status = 'awaiting_verification'),
        'verified', count(*) filter (where status = 'verified'),
        'verified_by_resident', count(*) filter (where status = 'verified' and verification_method = 'resident'),
        'disputed_open', count(*) filter (where status = 'disputed'),
        'ever_disputed', (select count(*) from disputed),
        'recleaned', count(*) filter (where reclean_count > 0),
        'avg_verification_hours', round(avg(extract(epoch from verified_at - completed_at) / 3600)
                                   filter (where verified_at is not null and completed_at is not null)::numeric, 1)) from t),
    'cleaning_by_day', (select coalesce(jsonb_agg(d order by d->>'date'), '[]'::jsonb) from (
        select jsonb_build_object('date', scheduled_date,
                                  'total', count(*),
                                  'verified', count(*) filter (where status = 'verified'),
                                  'disputed', count(*) filter (where id in (select task_id from disputed))) d
        from t group by scheduled_date) x),
    'complaints', (select jsonb_build_object(
        'total', count(*),
        'open', count(*) filter (where status not in ('resolved', 'closed')),
        'resolved', count(*) filter (where status = 'resolved'),
        'urgent_open', count(*) filter (where priority in ('high', 'urgent') and status not in ('resolved', 'closed')),
        'avg_resolution_hours', round(avg(extract(epoch from resolved_at - created_at) / 3600)
                                 filter (where status = 'resolved')::numeric, 1)) from c),
    'complaints_by_category', (select coalesce(jsonb_object_agg(category, n), '{}'::jsonb)
        from (select category, count(*) n from c group by category) x),
    'complaints_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
        from (select status, count(*) n from c group by status) x),
    'staff', (select coalesce(jsonb_agg(s order by s->>'name'), '[]'::jsonb) from (
        select jsonb_build_object(
          'id', p.id, 'name', p.full_name, 'shift', sp.shift, 'employment_status', sp.employment_status,
          'assigned', (select count(*) from t where t.assigned_staff_id = p.id),
          'open', (select count(*) from t where t.assigned_staff_id = p.id
                     and t.status in ('scheduled', 'reclean_scheduled', 'in_progress')),
          'awaiting', (select count(*) from t where t.assigned_staff_id = p.id and t.status = 'awaiting_verification'),
          'verified', (select count(*) from t where t.assigned_staff_id = p.id and t.status = 'verified'),
          'disputed', (select count(*) from t join disputed d on d.task_id = t.id where t.assigned_staff_id = p.id),
          'complaints_open', (select count(*) from public.complaints x where x.assigned_to = p.id
                                and x.status not in ('resolved', 'closed'))) s
        from public.profiles p join public.staff_profiles sp on sp.user_id = p.id
        where p.hostel_id = v_hostel and p.role = 'staff') y)
  ) into v_result;
  return v_result;
end $$;

-- =============================================================================
-- 9. Row Level Security
-- =============================================================================
alter table public.hostels               enable row level security;
alter table public.blocks                enable row level security;
alter table public.rooms                 enable row level security;
alter table public.profiles              enable row level security;
alter table public.staff_profiles        enable row level security;
alter table public.staff_invitations     enable row level security;
alter table public.room_allocations      enable row level security;
alter table public.room_assets           enable row level security;
alter table public.cleaning_tasks        enable row level security;
alter table public.cleaning_task_events  enable row level security;
alter table public.cleaning_evidence     enable row level security;
alter table public.complaints            enable row level security;
alter table public.complaint_updates     enable row level security;
alter table public.complaint_attachments enable row level security;
alter table public.notices               enable row level security;
alter table public.notifications         enable row level security;
alter table public.audit_logs            enable row level security;

-- hostels
create policy "members read their hostel" on public.hostels for select to authenticated
  using (private.is_hostel_member(id));
create policy "wardens update their hostel" on public.hostels for update to authenticated
  using (private.is_hostel_warden(id)) with check (private.is_hostel_warden(id));

-- blocks
create policy "members read blocks" on public.blocks for select to authenticated
  using (private.is_hostel_member(hostel_id));
create policy "wardens insert blocks" on public.blocks for insert to authenticated
  with check (private.is_hostel_warden(hostel_id));
create policy "wardens update blocks" on public.blocks for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));
create policy "wardens delete blocks" on public.blocks for delete to authenticated
  using (private.is_hostel_warden(hostel_id));

-- rooms
create policy "wardens and staff read rooms" on public.rooms for select to authenticated
  using (private.is_hostel_member(hostel_id) and private.app_role() in ('warden', 'staff'));
create policy "residents read own room" on public.rooms for select to authenticated
  using (id = private.app_room_id());
create policy "wardens insert rooms" on public.rooms for insert to authenticated
  with check (private.is_hostel_warden(hostel_id));
create policy "wardens update rooms" on public.rooms for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));
create policy "wardens delete empty rooms" on public.rooms for delete to authenticated
  using (private.is_hostel_warden(hostel_id) and occupancy = 0);

-- profiles
create policy "users read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "wardens read hostel profiles" on public.profiles for select to authenticated
  using (private.is_hostel_warden(hostel_id));
create policy "users update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- staff_profiles
create policy "staff read own staff profile" on public.staff_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "wardens read staff profiles" on public.staff_profiles for select to authenticated
  using (private.is_hostel_warden(hostel_id));
create policy "wardens update staff profiles" on public.staff_profiles for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));

-- staff_invitations (writes go through invite_staff / revoke_staff_invitation)
create policy "wardens read invitations" on public.staff_invitations for select to authenticated
  using (private.is_hostel_warden(hostel_id));

-- room_allocations (writes go through allocate_room / vacate_room)
create policy "residents read own allocations" on public.room_allocations for select to authenticated
  using (resident_id = (select auth.uid()));
create policy "wardens read allocations" on public.room_allocations for select to authenticated
  using (private.is_hostel_warden(hostel_id));

-- room_assets
create policy "read room assets" on public.room_assets for select to authenticated
  using ((private.is_hostel_member(hostel_id) and private.app_role() in ('warden', 'staff'))
         or room_id = private.app_room_id());
create policy "wardens insert assets" on public.room_assets for insert to authenticated
  with check (private.is_hostel_warden(hostel_id));
create policy "wardens update assets" on public.room_assets for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));
create policy "wardens delete assets" on public.room_assets for delete to authenticated
  using (private.is_hostel_warden(hostel_id));

-- cleaning_tasks (staff/resident state changes go through RPCs)
create policy "read visible cleaning tasks" on public.cleaning_tasks for select to authenticated
  using (
    private.is_hostel_warden(hostel_id)
    or (assigned_staff_id = (select auth.uid()) and private.app_role() = 'staff')
    or (private.app_role() = 'resident' and (room_id = private.app_room_id() or resident_id = (select auth.uid())))
  );
create policy "wardens create cleaning tasks" on public.cleaning_tasks for insert to authenticated
  with check (private.is_hostel_warden(hostel_id));
create policy "wardens edit cleaning tasks" on public.cleaning_tasks for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));

-- cleaning_task_events
create policy "read task history" on public.cleaning_task_events for select to authenticated
  using (private.can_view_cleaning_task(task_id));

-- cleaning_evidence
create policy "read task evidence" on public.cleaning_evidence for select to authenticated
  using (private.can_view_cleaning_task(task_id));
create policy "staff or residents add evidence" on public.cleaning_evidence for insert to authenticated
  with check (
    private.can_upload_cleaning_evidence(task_id)
    and ((kind = 'staff_evidence' and private.app_role() = 'staff')
         or (kind = 'dispute_evidence' and private.app_role() = 'resident'))
  );
create policy "uploader removes own evidence while open" on public.cleaning_evidence for delete to authenticated
  using (uploaded_by = (select auth.uid()) and private.can_upload_cleaning_evidence(task_id));

-- complaints (status changes go through update_complaint)
create policy "read visible complaints" on public.complaints for select to authenticated
  using (
    private.app_role() is not null and (
      resident_id = (select auth.uid())
      or assigned_to = (select auth.uid())
      or private.is_hostel_warden(hostel_id))
  );
create policy "members submit complaints" on public.complaints for insert to authenticated
  with check (resident_id = (select auth.uid()) and private.app_role() in ('resident', 'staff')
              and hostel_id = private.app_hostel_id());

-- complaint_updates / attachments
create policy "read complaint updates" on public.complaint_updates for select to authenticated
  using (private.can_view_complaint(complaint_id));
create policy "read complaint attachments" on public.complaint_attachments for select to authenticated
  using (private.can_view_complaint(complaint_id));
create policy "add complaint attachments" on public.complaint_attachments for insert to authenticated
  with check (private.can_upload_complaint_photo(complaint_id));

-- notices
create policy "members read published notices" on public.notices for select to authenticated
  using (
    private.is_hostel_warden(hostel_id)
    or (private.is_hostel_member(hostel_id)
        and published_at <= now()
        and (expires_at is null or expires_at > now())
        and (audience = 'everyone'
             or (audience = 'residents' and private.app_role() = 'resident')
             or (audience = 'staff' and private.app_role() = 'staff')))
  );
create policy "wardens insert notices" on public.notices for insert to authenticated
  with check (private.is_hostel_warden(hostel_id));
create policy "wardens update notices" on public.notices for update to authenticated
  using (private.is_hostel_warden(hostel_id)) with check (private.is_hostel_warden(hostel_id));
create policy "wardens delete notices" on public.notices for delete to authenticated
  using (private.is_hostel_warden(hostel_id));

-- notifications
create policy "users read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "users update own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "users delete own notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- audit_logs
create policy "wardens read audit log" on public.audit_logs for select to authenticated
  using (private.is_hostel_warden(hostel_id));

-- -----------------------------------------------------------------------------
-- 10. Privileges
-- -----------------------------------------------------------------------------
-- anon gets nothing except the sign-up hostel list.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.list_signup_hostels() to anon, authenticated;

-- authenticated: table access is filtered by RLS; restrict column-level writes
-- where a table should only ever receive partial updates.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.audit_logs, public.cleaning_task_events,
       public.complaint_updates, public.staff_invitations, public.room_allocations from authenticated;
revoke insert, delete on public.profiles, public.staff_profiles, public.hostels from authenticated;
revoke update on public.complaints from authenticated;
revoke insert on public.notifications from authenticated;
revoke delete on public.cleaning_tasks from authenticated;  -- cancel instead of deleting history

grant execute on function
  public.get_hostel_directory(),
  public.allocate_room(uuid, uuid, date, text),
  public.vacate_room(uuid, date, text),
  public.invite_staff(text, text, public.staff_shift, uuid),
  public.revoke_staff_invitation(uuid),
  public.promote_to_staff(uuid, public.staff_shift, uuid),
  public.set_account_status(uuid, public.account_status),
  public.start_cleaning_task(uuid),
  public.save_cleaning_progress(uuid, text[], text),
  public.submit_cleaning_task(uuid, text),
  public.verify_cleaning_task(uuid, text),
  public.dispute_cleaning_task(uuid, text, text),
  public.resolve_cleaning_dispute(uuid, text, text, uuid, date, time),
  public.warden_override_verification(uuid, text),
  public.cancel_cleaning_task(uuid, text),
  public.send_verification_reminder(uuid),
  public.update_complaint(uuid, public.complaint_status, text, uuid, public.complaint_priority),
  public.add_complaint_comment(uuid, text),
  public.mark_all_notifications_read(),
  public.get_hostel_report(date, date)
to authenticated;

-- private helpers: RLS needs these; nothing else should call them directly.
revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.app_role(), private.app_hostel_id(), private.app_room_id(),
  private.is_hostel_warden(uuid), private.is_hostel_member(uuid), private.is_api_caller(),
  private.try_uuid(text), private.can_view_cleaning_task(uuid), private.can_view_complaint(uuid),
  private.can_upload_cleaning_evidence(uuid), private.can_upload_complaint_photo(uuid),
  private.default_checklist(text), private.normalize_checklist(jsonb)
to authenticated;

-- =============================================================================
-- 11. Administrator bootstrap helpers (run from the SQL editor only)
-- =============================================================================
-- Create a hostel:           select private.create_hostel('Aravali Boys Hostel', 'ARV', 'North Campus');
-- Make a user the warden:    select private.make_warden('warden@example.edu', 'ARV');
create or replace function private.create_hostel(p_name text, p_code text, p_address text default null)
returns uuid language sql security definer set search_path = '' as $$
  insert into public.hostels (hostel_name, hostel_code, address)
  values (trim(p_name), upper(trim(p_code)), nullif(trim(p_address), ''))
  returning id
$$;

create or replace function private.make_warden(p_email text, p_hostel_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_hostel uuid;
begin
  select id into v_hostel from public.hostels where hostel_code = upper(trim(p_hostel_code));
  if v_hostel is null then raise exception 'Hostel % not found', p_hostel_code; end if;
  select id into v_user from public.profiles where email = lower(trim(p_email));
  if v_user is null then raise exception 'No account for %. Sign up in the app first.', p_email; end if;
  if exists (select 1 from public.room_allocations where resident_id = v_user and status = 'active') then
    raise exception 'This account has an active room allocation. Vacate it first.';
  end if;
  update public.profiles set role = 'warden', hostel_id = v_hostel, room_id = null where id = v_user;
  delete from public.staff_profiles where user_id = v_user;
  update public.hostels set warden_id = coalesce(warden_id, v_user) where id = v_hostel;
  insert into public.audit_logs (hostel_id, actor_id, action, entity_type, entity_id, details)
  values (v_hostel, null, 'warden.provisioned', 'staff', v_user, jsonb_build_object('email', lower(trim(p_email))));
  return v_user;
end $$;
revoke execute on function private.create_hostel(text, text, text), private.make_warden(text, text)
  from public, anon, authenticated;

-- =============================================================================
-- 12. Storage buckets & policies
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('cleaning-evidence', 'cleaning-evidence', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('complaint-photos',  'complaint-photos',  false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Object names are "<task_id>/<random>.<ext>" and "<complaint_id>/<random>.<ext>".
create policy "hostelsync: read cleaning evidence" on storage.objects for select to authenticated
  using (bucket_id = 'cleaning-evidence'
         and private.can_view_cleaning_task(private.try_uuid((storage.foldername(name))[1])));
create policy "hostelsync: upload cleaning evidence" on storage.objects for insert to authenticated
  with check (bucket_id = 'cleaning-evidence'
              and private.can_upload_cleaning_evidence(private.try_uuid((storage.foldername(name))[1])));
create policy "hostelsync: delete own cleaning evidence" on storage.objects for delete to authenticated
  using (bucket_id = 'cleaning-evidence' and owner_id = (select auth.uid())::text
         and private.can_upload_cleaning_evidence(private.try_uuid((storage.foldername(name))[1])));

create policy "hostelsync: read complaint photos" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-photos'
         and private.can_view_complaint(private.try_uuid((storage.foldername(name))[1])));
create policy "hostelsync: upload complaint photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'complaint-photos'
              and private.can_upload_complaint_photo(private.try_uuid((storage.foldername(name))[1])));

-- =============================================================================
-- 13. Realtime
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.cleaning_tasks, public.complaints;
  end if;
end $$;
