import type {
  AssetCondition,
  CleaningStatus,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  EmploymentStatus,
  NoticeAudience,
  NoticeCategory,
  Role,
  RoomStatus,
  RoomType,
  StaffShift,
} from './types';

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export const ROLE_LABEL: Record<Role, string> = {
  resident: 'Resident',
  warden: 'Warden',
  staff: 'Housekeeping staff',
};

export const CLEANING_STATUS: Record<CleaningStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'info' },
  awaiting_verification: { label: 'Awaiting verification', tone: 'warning' },
  verified: { label: 'Verified', tone: 'success' },
  disputed: { label: 'Disputed', tone: 'danger' },
  reclean_scheduled: { label: 'Re-clean scheduled', tone: 'brand' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const SERVICE_TYPES = [
  'Daily Cleaning & Sanitization',
  'Deep Mopping & Dustbin Sanitization',
  'Bathroom Deep Clean',
  'Full Room Sanitation',
  'Balcony Scrub & Window Dusting',
];

export const DISPUTE_REASONS = [
  'Floor still dirty or stained',
  'Room not cleaned at all',
  'Dustbins not emptied',
  'Bathroom not cleaned properly',
  'Balcony or washbasin skipped',
  'Other quality issue',
];

export const COMPLAINT_CATEGORY: Record<ComplaintCategory, string> = {
  plumbing: 'Plumbing',
  electrical: 'Electrical',
  carpentry: 'Carpentry & furniture',
  cleaning: 'Cleaning & hygiene',
  internet: 'Internet / Wi-Fi',
  pest_control: 'Pest control',
  other: 'Other',
};

export const COMPLAINT_PRIORITY: Record<ComplaintPriority, { label: string; tone: Tone }> = {
  low: { label: 'Low', tone: 'neutral' },
  medium: { label: 'Medium', tone: 'info' },
  high: { label: 'High', tone: 'warning' },
  urgent: { label: 'Urgent', tone: 'danger' },
};

export const COMPLAINT_STATUS: Record<ComplaintStatus, { label: string; tone: Tone }> = {
  submitted: { label: 'Submitted', tone: 'neutral' },
  reviewed: { label: 'Reviewed', tone: 'info' },
  assigned: { label: 'Assigned', tone: 'brand' },
  in_progress: { label: 'In progress', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export const COMPLAINT_FLOW: ComplaintStatus[] = ['submitted', 'reviewed', 'assigned', 'in_progress', 'resolved'];

export const NOTICE_CATEGORY: Record<NoticeCategory, { label: string; tone: Tone }> = {
  general: { label: 'General', tone: 'neutral' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
  cleaning: { label: 'Cleaning', tone: 'brand' },
  events: { label: 'Events', tone: 'info' },
  rules: { label: 'Rules', tone: 'neutral' },
  urgent: { label: 'Urgent', tone: 'danger' },
};

export const NOTICE_AUDIENCE: Record<NoticeAudience, string> = {
  everyone: 'Everyone',
  residents: 'Residents only',
  staff: 'Staff only',
};

export const ROOM_TYPE: Record<RoomType, string> = {
  single: 'Single',
  double: 'Double',
  triple: 'Triple',
  quad: 'Quad',
  dormitory: 'Dormitory',
};

export const ROOM_STATUS: Record<RoomStatus, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
};

export const SHIFT: Record<StaffShift, string> = {
  morning: 'Morning · 6 AM – 2 PM',
  afternoon: 'Afternoon · 10 AM – 6 PM',
  evening: 'Evening · 2 PM – 10 PM',
  night: 'Night · 10 PM – 6 AM',
};

export const EMPLOYMENT: Record<EmploymentStatus, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  on_leave: { label: 'On leave', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
};

export const ASSET_CONDITION: Record<AssetCondition, { label: string; tone: Tone }> = {
  good: { label: 'Good', tone: 'success' },
  fair: { label: 'Fair', tone: 'info' },
  needs_repair: { label: 'Needs repair', tone: 'warning' },
  missing: { label: 'Missing', tone: 'danger' },
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
