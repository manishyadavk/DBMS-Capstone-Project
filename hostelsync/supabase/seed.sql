-- =============================================================================
-- HostelSync — DEVELOPMENT SEED DATA  (never run this on production)
-- -----------------------------------------------------------------------------
-- Creates one demo hostel with rooms, demo accounts for every role, and
-- cleaning tasks / complaints / notices in realistic states so you can click
-- through every workflow. All demo e-mails end in @hostelsync.dev and every
-- record created here is tagged "[DEV SEED]" in the audit log.
--
-- Demo password for every account:  HostelSync@2026
--   Warden    neha.kumari@hostelsync.dev
--   Staff     rahul.singh@hostelsync.dev, sunita.devi@hostelsync.dev, vikram.yadav@hostelsync.dev
--   Resident  aarav.sharma@hostelsync.dev (room A-101; has a cleaning awaiting verification)
--             ananya.iyer@hostelsync.dev  (room A-103; has an open dispute)
--             ishaan.gupta@hostelsync.dev (registered, waiting for room allocation)
--
-- Run AFTER the migration, in the Supabase SQL editor. Safe to run once; it
-- aborts if the demo hostel already exists.
-- Evidence photos in the seed point to files that do not exist in Storage; the
-- app shows them as "photo unavailable". Upload real photos through the app.
-- =============================================================================
do $seed$
declare
  v_hostel uuid;
  v_block_a uuid;
  v_block_b uuid;
  v_pw text := extensions.crypt('HostelSync@2026', extensions.gen_salt('bf'));
  v_warden uuid; v_rahul uuid; v_sunita uuid; v_vikram uuid;
  v_aarav uuid; v_priya uuid; v_rohan uuid; v_ananya uuid; v_kabir uuid; v_meera uuid; v_ishaan uuid;
  v_room record;
  v_t uuid; t1 uuid; t2 uuid; t3 uuid; t4 uuid; t5 uuid; t6 uuid; t7 uuid; t8 uuid;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid;
  u record;
begin
  if exists (select 1 from public.hostels where hostel_code = 'ARV') then
    raise exception 'Demo hostel ARV already exists — seed has already been applied.';
  end if;

  -- Hostel, blocks, rooms ----------------------------------------------------------
  v_hostel := private.create_hostel('Aravali Residence Hall', 'ARV', 'North Campus, University Road');
  insert into public.blocks (hostel_id, block_name, block_code) values (v_hostel, 'Block A', 'A') returning id into v_block_a;
  insert into public.blocks (hostel_id, block_name, block_code) values (v_hostel, 'Block B', 'B') returning id into v_block_b;

  insert into public.rooms (hostel_id, block_id, room_number, floor, room_type, capacity, status) values
    (v_hostel, v_block_a, 'A-101', 1, 'double', 2, 'active'),
    (v_hostel, v_block_a, 'A-102', 1, 'single', 1, 'active'),
    (v_hostel, v_block_a, 'A-103', 1, 'double', 2, 'active'),
    (v_hostel, v_block_a, 'A-104', 1, 'double', 2, 'active'),
    (v_hostel, v_block_a, 'A-105', 1, 'triple', 3, 'active'),
    (v_hostel, v_block_a, 'A-106', 1, 'single', 1, 'maintenance'),
    (v_hostel, v_block_a, 'A-201', 2, 'double', 2, 'active'),
    (v_hostel, v_block_a, 'A-202', 2, 'double', 2, 'active'),
    (v_hostel, v_block_a, 'A-203', 2, 'triple', 3, 'active'),
    (v_hostel, v_block_b, 'B-101', 1, 'double', 2, 'active'),
    (v_hostel, v_block_b, 'B-102', 1, 'single', 1, 'active'),
    (v_hostel, v_block_b, 'B-103', 1, 'double', 2, 'active'),
    (v_hostel, v_block_b, 'B-201', 2, 'quad', 4, 'active'),
    (v_hostel, v_block_b, 'B-202', 2, 'double', 2, 'active');

  -- Staff invitations first, so the accounts become staff on creation -------------
  insert into public.staff_invitations (hostel_id, email, full_name, shift, assigned_block_id) values
    (v_hostel, 'rahul.singh@hostelsync.dev', 'Rahul Singh', 'morning', v_block_a),
    (v_hostel, 'sunita.devi@hostelsync.dev', 'Sunita Devi', 'afternoon', v_block_b),
    (v_hostel, 'vikram.yadav@hostelsync.dev', 'Vikram Yadav', 'evening', null);

  -- Auth users (profiles are created by the on_auth_user_created trigger) ----------
  for u in select * from (values
    ('neha.kumari@hostelsync.dev',  'Neha Kumari',  '+91 98400 11220', null,        null),
    ('rahul.singh@hostelsync.dev',  'Rahul Singh',  '+91 98400 22331', null,        null),
    ('sunita.devi@hostelsync.dev',  'Sunita Devi',  '+91 98402 88712', null,        null),
    ('vikram.yadav@hostelsync.dev', 'Vikram Yadav', '+91 98403 44551', null,        null),
    ('aarav.sharma@hostelsync.dev', 'Aarav Sharma', '+91 99100 10001', '22CS1042',  'A-101'),
    ('priya.verma@hostelsync.dev',  'Priya Verma',  '+91 99100 10002', '22EC1013',  'A-101'),
    ('rohan.mehta@hostelsync.dev',  'Rohan Mehta',  '+91 99100 10003', '23ME1101',  'A-102'),
    ('ananya.iyer@hostelsync.dev',  'Ananya Iyer',  '+91 99100 10004', '22CS1077',  'A-103'),
    ('kabir.khan@hostelsync.dev',   'Kabir Khan',   '+91 99100 10005', '24BT1009',  'B-101'),
    ('meera.nair@hostelsync.dev',   'Meera Nair',   '+91 99100 10006', '23CH1020',  'B-102'),
    ('ishaan.gupta@hostelsync.dev', 'Ishaan Gupta', '+91 99100 10007', '25CS1150',  'A-104')
  ) as x(email, full_name, phone, roll, room) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
            u.email, v_pw, now(), '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('full_name', u.full_name, 'phone', u.phone, 'roll_number', u.roll,
                               'hostel_id', v_hostel, 'requested_room', u.room,
                               'requested_block', left(u.room, 1)),
            now() - interval '30 days', now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    select gen_random_uuid(), au.id, au.id::text,
           jsonb_build_object('sub', au.id::text, 'email', au.email, 'email_verified', true),
           'email', now(), now(), now()
    from auth.users au where au.email = u.email;
  end loop;

  select id into v_warden from public.profiles where email = 'neha.kumari@hostelsync.dev';
  select id into v_rahul  from public.profiles where email = 'rahul.singh@hostelsync.dev';
  select id into v_sunita from public.profiles where email = 'sunita.devi@hostelsync.dev';
  select id into v_vikram from public.profiles where email = 'vikram.yadav@hostelsync.dev';
  select id into v_aarav  from public.profiles where email = 'aarav.sharma@hostelsync.dev';
  select id into v_priya  from public.profiles where email = 'priya.verma@hostelsync.dev';
  select id into v_rohan  from public.profiles where email = 'rohan.mehta@hostelsync.dev';
  select id into v_ananya from public.profiles where email = 'ananya.iyer@hostelsync.dev';
  select id into v_kabir  from public.profiles where email = 'kabir.khan@hostelsync.dev';
  select id into v_meera  from public.profiles where email = 'meera.nair@hostelsync.dev';
  select id into v_ishaan from public.profiles where email = 'ishaan.gupta@hostelsync.dev';

  perform private.make_warden('neha.kumari@hostelsync.dev', 'ARV');

  -- From here on, act as real users so every trigger, history row and
  -- notification is produced exactly as it would be through the app.
  perform set_config('request.jwt.claims', json_build_object('sub', v_warden, 'role', 'authenticated')::text, true);

  perform public.allocate_room(v_aarav,  (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-101'), current_date - 60);
  perform public.allocate_room(v_priya,  (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-101'), current_date - 60);
  perform public.allocate_room(v_rohan,  (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-102'), current_date - 45);
  perform public.allocate_room(v_ananya, (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-103'), current_date - 45);
  perform public.allocate_room(v_kabir,  (select id from public.rooms where hostel_id = v_hostel and room_number = 'B-101'), current_date - 20);
  perform public.allocate_room(v_meera,  (select id from public.rooms where hostel_id = v_hostel and room_number = 'B-102'), current_date - 20);

  -- Room assets for A-101 ------------------------------------------------------------
  insert into public.room_assets (room_id, hostel_id, name, asset_code, quantity, condition, last_inspected_at, notes)
  select r.id, v_hostel, a.name, a.code, a.qty, a.cond::public.asset_condition, current_date - 40, a.notes
  from public.rooms r,
  (values ('Single bed frame', 'A101-BED', 2, 'good', null),
          ('Study desk with drawer', 'A101-DSK', 2, 'good', null),
          ('Study chair', 'A101-CHR', 2, 'fair', 'One chair has a loose armrest'),
          ('Built-in wardrobe', 'A101-WRD', 2, 'good', null),
          ('Ceiling fan', 'A101-FAN', 1, 'good', null),
          ('Balcony washbasin & mirror', 'A101-WSH', 1, 'needs_repair', 'Tap drips — see complaint')) as a(name, code, qty, cond, notes)
  where r.hostel_id = v_hostel and r.room_number = 'A-101';

  -- Cleaning tasks -----------------------------------------------------------------
  insert into public.cleaning_tasks (hostel_id, room_id, assigned_staff_id, service_type, scheduled_date, scheduled_time, checklist, created_by)
  select v_hostel, r.id, x.staff, x.svc, current_date + x.day_offset, x.tm::time, private.default_checklist(x.svc), v_warden
  from (values
     ('A-101', v_rahul,  'Daily Cleaning & Sanitization', -2, '09:30'),   -- t1 verified
     ('A-102', v_rahul,  'Daily Cleaning & Sanitization', -1, '10:00'),   -- t2 verified (override)
     ('A-101', v_rahul,  'Deep Mopping & Dustbin Sanitization', 0, '09:00'), -- t3 awaiting verification
     ('A-103', v_rahul,  'Bathroom Deep Clean', 0, '10:30'),               -- t4 disputed
     ('A-102', v_rahul,  'Daily Cleaning & Sanitization', 0, '11:30'),     -- t5 in progress
     ('B-101', v_sunita, 'Full Room Sanitation', 0, '14:00'),              -- t6 scheduled
     ('B-102', v_sunita, 'Daily Cleaning & Sanitization', 1, '14:30'),     -- t7 scheduled
     ('A-105', v_vikram, 'Balcony Scrub & Window Dusting', 1, '17:00')     -- t8 scheduled
  ) as x(room, staff, svc, day_offset, tm)
  join public.rooms r on r.hostel_id = v_hostel and r.room_number = x.room;

  select id into t1 from public.cleaning_tasks where hostel_id = v_hostel and scheduled_date = current_date - 2;
  select id into t2 from public.cleaning_tasks where hostel_id = v_hostel and scheduled_date = current_date - 1;
  select t.id into t3 from public.cleaning_tasks t join public.rooms r on r.id = t.room_id where t.hostel_id = v_hostel and r.room_number = 'A-101' and t.scheduled_date = current_date;
  select t.id into t4 from public.cleaning_tasks t join public.rooms r on r.id = t.room_id where t.hostel_id = v_hostel and r.room_number = 'A-103';
  select t.id into t5 from public.cleaning_tasks t join public.rooms r on r.id = t.room_id where t.hostel_id = v_hostel and r.room_number = 'A-102' and t.scheduled_date = current_date;

  -- Staff (Rahul) works through t1..t5
  perform set_config('request.jwt.claims', json_build_object('sub', v_rahul, 'role', 'authenticated')::text, true);
  foreach v_t in array array[t1, t2, t3, t4] loop
    perform public.start_cleaning_task(v_t);
    perform public.save_cleaning_progress(v_t, (select array_agg(i->>'id') from public.cleaning_tasks ct, jsonb_array_elements(ct.checklist) i where ct.id = v_t), 'Completed as per checklist.');
    insert into public.cleaning_evidence (task_id, uploaded_by, photo_path, caption, kind)
    values (v_t, v_rahul, v_t || '/seed-after.jpg', 'After cleaning (seed placeholder)', 'staff_evidence');
    perform public.submit_cleaning_task(v_t, 'Completed as per checklist.');
  end loop;
  perform public.start_cleaning_task(t5);
  perform public.save_cleaning_progress(t5, array['c1', 'c2'], null);

  -- Residents respond
  perform set_config('request.jwt.claims', json_build_object('sub', v_aarav, 'role', 'authenticated')::text, true);
  perform public.verify_cleaning_task(t1, 'Room looks great, thank you.');
  perform set_config('request.jwt.claims', json_build_object('sub', v_ananya, 'role', 'authenticated')::text, true);
  perform public.dispute_cleaning_task(t4, 'Bathroom not cleaned properly',
    'Washbasin still has stains and the floor drain was not cleared.');

  -- Backdate timestamps so the history looks realistic (trusted SQL only)
  update public.cleaning_tasks set started_at = scheduled_date + time '09:35', completed_at = scheduled_date + time '10:05',
         verified_at = scheduled_date + time '12:40' where id = t1;
  update public.cleaning_tasks set started_at = scheduled_date + time '10:02', completed_at = scheduled_date + time '10:40' where id = t2;
  update public.cleaning_tasks set started_at = now() - interval '6 hours', completed_at = now() - interval '5 hours' where id = t3;
  update public.cleaning_task_events e set created_at = coalesce(
      case e.to_status when 'in_progress' then t.started_at when 'awaiting_verification' then t.completed_at
                       when 'verified' then t.verified_at end, e.created_at)
    from public.cleaning_tasks t where t.id = e.task_id and t.id in (t1, t2, t3);

  -- Warden signs off t2 (no resident response for > 4 hours)
  perform set_config('request.jwt.claims', json_build_object('sub', v_warden, 'role', 'authenticated')::text, true);
  perform public.warden_override_verification(t2, 'No response from resident after 4 hours; inspected in person.');

  -- Complaints ---------------------------------------------------------------------
  insert into public.complaints (hostel_id, resident_id, room_id, category, title, description, priority)
  values (v_hostel, v_aarav, (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-101'), 'plumbing', 'Balcony washbasin tap dripping',
          'The balcony washbasin tap drips constantly even when fully closed. Water is pooling near the drain.', 'medium')
  returning id into c1;
  insert into public.complaints (hostel_id, resident_id, room_id, category, title, description, priority)
  values (v_hostel, v_kabir, (select id from public.rooms where hostel_id = v_hostel and room_number = 'B-101'), 'electrical', 'Ceiling fan regulator not working',
          'Fan runs only at full speed; the regulator knob does nothing.', 'high')
  returning id into c2;
  insert into public.complaints (hostel_id, resident_id, room_id, category, title, description, priority)
  values (v_hostel, v_meera, (select id from public.rooms where hostel_id = v_hostel and room_number = 'B-102'), 'internet', 'Wi-Fi drops every evening',
          'Hostel Wi-Fi disconnects between 8 PM and 11 PM in room B-102.', 'low')
  returning id into c3;
  insert into public.complaints (hostel_id, resident_id, room_id, category, title, description, priority)
  values (v_hostel, v_rohan, (select id from public.rooms where hostel_id = v_hostel and room_number = 'A-102'), 'carpentry', 'Wardrobe door hinge broken',
          'Left wardrobe door has come off its top hinge and cannot be closed.', 'medium')
  returning id into c4;

  perform set_config('request.jwt.claims', json_build_object('sub', v_warden, 'role', 'authenticated')::text, true);
  perform public.update_complaint(c1, null, 'Plumber scheduled for tomorrow morning.', v_vikram, null);
  perform public.update_complaint(c2, 'reviewed', 'Electrician visit requested from estate office.', null, 'urgent');
  perform public.update_complaint(c4, null, null, v_vikram, null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_vikram, 'role', 'authenticated')::text, true);
  perform public.update_complaint(c4, 'in_progress', 'Replacement hinge sourced.', null, null);
  perform public.update_complaint(c4, 'resolved', 'Hinge replaced and door aligned.', null, null);

  -- Notices ------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_warden, 'role', 'authenticated')::text, true);
  insert into public.notices (hostel_id, title, content, category, audience, is_pinned) values
    (v_hostel, 'Water tank cleaning on Sunday',
     'Water supply to Block A and Block B will be suspended on Sunday from 9 AM to 1 PM for overhead tank cleaning. Please store water in advance.',
     'maintenance', 'everyone', true),
    (v_hostel, 'Verify your room cleaning within 4 hours',
     'After housekeeping submits a room, residents have 4 hours to verify or raise a dispute with photos. After that the warden may sign off on your behalf.',
     'cleaning', 'residents', false),
    (v_hostel, 'Shift handover checklist',
     'All housekeeping staff must upload at least one after-cleaning photo per room before submitting. Re-cleans are prioritised at the start of each shift.',
     'rules', 'staff', false),
    (v_hostel, 'Cultural night registrations open',
     'Register at the warden office by Friday for the inter-block cultural night.', 'events', 'residents', false);

  perform set_config('request.jwt.claims', '', true);

  insert into public.audit_logs (hostel_id, action, entity_type, details)
  values (v_hostel, 'seed.applied', 'hostel', jsonb_build_object('note', '[DEV SEED] demo data created'));
end $seed$;
