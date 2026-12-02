// Domain types mirroring supabase/migrations/20261202000000_hostelsync_schema.sql

export type Role = 'resident' | 'warden' | 'staff';
export type AccountStatus = 'active' | 'suspended';
export type RoomType = 'single' | 'double' | 'triple' | 'quad' | 'dormitory';
export type RoomStatus = 'active' | 'maintenance' | 'inactive';
export type CleaningStatus =
  | 'scheduled'
  | 'in_progress'
  | 'awaiting_verification'
  | 'verified'
  | 'disputed'
  | 'reclean_scheduled'
  | 'cancelled';
export type ComplaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'carpentry'
  | 'cleaning'
  | 'internet'
  | 'pest_control'
  | 'other';
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';
export type ComplaintStatus = 'submitted' | 'reviewed' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
export type NoticeAudience = 'everyone' | 'residents' | 'staff';
export type NoticeCategory = 'general' | 'maintenance' | 'cleaning' | 'events' | 'rules' | 'urgent';
export type NotificationType = 'info' | 'success' | 'warning' | 'urgent';
export type StaffShift = 'morning' | 'afternoon' | 'evening' | 'night';
export type EmploymentStatus = 'active' | 'on_leave' | 'inactive';
export type AssetCondition = 'good' | 'fair' | 'needs_repair' | 'missing';
export type EvidenceKind = 'staff_evidence' | 'dispute_evidence';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  roll_number: string | null;
  role: Role;
  hostel_id: string | null;
  room_id: string | null;
  requested_block: string | null;
  requested_room: string | null;
  avatar_url: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface Hostel {
  id: string;
  hostel_name: string;
  hostel_code: string;
  address: string | null;
  warden_id: string | null;
}

export interface SignupHostel {
  id: string;
  hostel_name: string;
  hostel_code: string;
  blocks: { code: string; name: string }[];
}

export interface Block {
  id: string;
  hostel_id: string;
  block_name: string;
  block_code: string;
}

export interface Room {
  id: string;
  hostel_id: string;
  block_id: string;
  room_number: string;
  floor: number;
  room_type: RoomType;
  capacity: number;
  occupancy: number;
  status: RoomStatus;
  notes: string | null;
  created_at: string;
  block?: { block_code: string; block_name: string } | null;
}

export interface RoomAllocation {
  id: string;
  resident_id: string;
  room_id: string;
  hostel_id: string;
  allocation_date: string;
  vacating_date: string | null;
  status: 'active' | 'ended';
  allocated_by: string | null;
  notes: string | null;
  created_at: string;
  room?: { room_number: string } | null;
}

export interface RoomAsset {
  id: string;
  room_id: string;
  name: string;
  asset_code: string | null;
  quantity: number;
  condition: AssetCondition;
  last_inspected_at: string | null;
  notes: string | null;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface CleaningTask {
  id: string;
  task_code: string;
  hostel_id: string;
  room_id: string;
  resident_id: string | null;
  assigned_staff_id: string | null;
  service_type: string;
  scheduled_date: string;
  scheduled_time: string | null;
  status: CleaningStatus;
  checklist: ChecklistItem[];
  staff_notes: string | null;
  resident_notes: string | null;
  dispute_reason: string | null;
  dispute_details: string | null;
  warden_notes: string | null;
  reclean_count: number;
  verification_method: 'resident' | 'warden_override' | null;
  verified_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  verified_at: string | null;
  room?: { room_number: string; floor: number; block: { block_code: string } | null } | null;
}

export interface CleaningTaskEvent {
  id: string;
  task_id: string;
  actor_id: string | null;
  from_status: CleaningStatus | null;
  to_status: CleaningStatus;
  note: string | null;
  created_at: string;
}

export interface CleaningEvidence {
  id: string;
  task_id: string;
  uploaded_by: string | null;
  photo_path: string;
  caption: string | null;
  kind: EvidenceKind;
  uploaded_at: string;
}

export interface Complaint {
  id: string;
  ticket_number: string;
  hostel_id: string;
  resident_id: string | null;
  room_id: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assigned_to: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  room?: { room_number: string } | null;
}

export interface ComplaintUpdate {
  id: string;
  complaint_id: string;
  updated_by: string | null;
  status: ComplaintStatus | null;
  message: string | null;
  created_at: string;
}

export interface ComplaintAttachment {
  id: string;
  complaint_id: string;
  uploaded_by: string | null;
  photo_path: string;
  uploaded_at: string;
}

export interface Notice {
  id: string;
  hostel_id: string;
  title: string;
  content: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  is_pinned: boolean;
  created_by: string | null;
  published_at: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  related_entity_type: 'cleaning_task' | 'complaint' | 'notice' | 'room_allocation' | 'staff' | null;
  related_entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface StaffProfile {
  id: string;
  user_id: string;
  hostel_id: string;
  shift: StaffShift;
  assigned_block_id: string | null;
  employment_status: EmploymentStatus;
}

export interface StaffInvitation {
  id: string;
  hostel_id: string;
  email: string;
  full_name: string;
  shift: StaffShift;
  assigned_block_id: string | null;
  status: 'pending' | 'accepted' | 'revoked';
  created_at: string;
  accepted_at: string | null;
}

export interface DirectoryEntry {
  id: string;
  full_name: string;
  role: Role;
  avatar_url: string | null;
  phone: string | null;
  room_id: string | null;
}

export interface AuditLog {
  id: number;
  hostel_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface HostelReport {
  rooms: {
    total: number;
    capacity: number;
    occupied_beds: number;
    vacant_rooms: number;
    full_rooms: number;
    maintenance: number;
  };
  cleaning: {
    total: number;
    scheduled: number;
    in_progress: number;
    awaiting_verification: number;
    verified: number;
    verified_by_resident: number;
    disputed_open: number;
    ever_disputed: number;
    recleaned: number;
    avg_verification_hours: number | null;
  };
  cleaning_by_day: { date: string; total: number; verified: number; disputed: number }[];
  complaints: {
    total: number;
    open: number;
    resolved: number;
    urgent_open: number;
    avg_resolution_hours: number | null;
  };
  complaints_by_category: Partial<Record<ComplaintCategory, number>>;
  complaints_by_status: Partial<Record<ComplaintStatus, number>>;
  staff: {
    id: string;
    name: string;
    shift: StaffShift;
    employment_status: EmploymentStatus;
    assigned: number;
    open: number;
    awaiting: number;
    verified: number;
    disputed: number;
    complaints_open: number;
  }[];
}
