import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCurrentUser } from '../context/AuthContext';
import { profileService } from '../services/profileService';
import { cleaningService, type TaskFilters } from '../services/cleaningService';
import { complaintService } from '../services/complaintService';
import { roomService } from '../services/roomService';
import { noticeService } from '../services/noticeService';
import { notificationService } from '../services/notificationService';
import { staffService } from '../services/staffService';
import { reportService } from '../services/reportService';
import { storageService, type Bucket } from '../services/storageService';
import type { ComplaintStatus, DirectoryEntry } from '../lib/types';

/** Central query keys so mutations can invalidate precisely. */
export const qk = {
  directory: ['directory'] as const,
  tasks: (f?: TaskFilters) => ['tasks', f ?? {}] as const,
  task: (id: string) => ['task', id] as const,
  taskEvents: (id: string) => ['task', id, 'events'] as const,
  taskEvidence: (id: string) => ['task', id, 'evidence'] as const,
  complaints: (s?: ComplaintStatus[]) => ['complaints', s ?? []] as const,
  complaint: (id: string) => ['complaint', id] as const,
  complaintUpdates: (id: string) => ['complaint', id, 'updates'] as const,
  complaintAttachments: (id: string) => ['complaint', id, 'attachments'] as const,
  rooms: ['rooms'] as const,
  room: (id: string) => ['room', id] as const,
  blocks: ['blocks'] as const,
  allocations: (active: boolean) => ['allocations', active] as const,
  myAllocations: ['my-allocations'] as const,
  assets: (roomId: string) => ['assets', roomId] as const,
  residents: ['residents'] as const,
  staff: ['staff'] as const,
  myStaffProfile: ['my-staff-profile'] as const,
  invitations: ['invitations'] as const,
  notices: ['notices'] as const,
  notifications: ['notifications'] as const,
  report: (from: string, to: string) => ['report', from, to] as const,
  audit: (page: number, entity?: string, search?: string) => ['audit', page, entity ?? '', search ?? ''] as const,
  signed: (bucket: Bucket, paths: string[]) => ['signed', bucket, ...paths] as const,
};

export function useDirectory() {
  const query = useQuery({ queryKey: qk.directory, queryFn: profileService.getDirectory, staleTime: 5 * 60_000 });
  const byId = useMemo(() => {
    const m = new Map<string, DirectoryEntry>();
    for (const p of query.data ?? []) m.set(p.id, p);
    return m;
  }, [query.data]);
  const nameOf = (id: string | null | undefined, fallback = '—') => (id ? (byId.get(id)?.full_name ?? fallback) : fallback);
  const staff = (query.data ?? []).filter((p) => p.role === 'staff');
  return { ...query, byId, nameOf, staff };
}

export function useTasks(filters: TaskFilters = {}, enabled = true) {
  return useQuery({ queryKey: qk.tasks(filters), queryFn: () => cleaningService.listTasks(filters), enabled });
}

export function useTask(id: string | null) {
  return useQuery({ queryKey: qk.task(id ?? ''), queryFn: () => cleaningService.getTask(id!), enabled: !!id });
}

export function useTaskEvents(id: string | null) {
  return useQuery({ queryKey: qk.taskEvents(id ?? ''), queryFn: () => cleaningService.getEvents(id!), enabled: !!id });
}

export function useTaskEvidence(id: string | null) {
  return useQuery({
    queryKey: qk.taskEvidence(id ?? ''),
    queryFn: () => cleaningService.getEvidence(id!),
    enabled: !!id,
  });
}

export function useSignedUrls(bucket: Bucket, paths: string[]) {
  return useQuery({
    queryKey: qk.signed(bucket, paths),
    queryFn: () => storageService.signedUrls(bucket, paths),
    enabled: paths.length > 0,
    staleTime: 30 * 60_000,
  });
}

export function useComplaints(statuses?: ComplaintStatus[]) {
  return useQuery({ queryKey: qk.complaints(statuses), queryFn: () => complaintService.list({ statuses }) });
}

export function useComplaint(id: string | null) {
  return useQuery({ queryKey: qk.complaint(id ?? ''), queryFn: () => complaintService.get(id!), enabled: !!id });
}

export function useComplaintUpdates(id: string | null) {
  return useQuery({
    queryKey: qk.complaintUpdates(id ?? ''),
    queryFn: () => complaintService.updates(id!),
    enabled: !!id,
  });
}

export function useComplaintAttachments(id: string | null) {
  return useQuery({
    queryKey: qk.complaintAttachments(id ?? ''),
    queryFn: () => complaintService.attachments(id!),
    enabled: !!id,
  });
}

export function useRooms(enabled = true) {
  const { hostelId } = useCurrentUser();
  return useQuery({ queryKey: qk.rooms, queryFn: () => roomService.listRooms(hostelId!), enabled: enabled && !!hostelId });
}

export function useRoom(id: string | null) {
  return useQuery({ queryKey: qk.room(id ?? ''), queryFn: () => roomService.getRoom(id!), enabled: !!id });
}

export function useBlocks() {
  const { hostelId } = useCurrentUser();
  return useQuery({ queryKey: qk.blocks, queryFn: () => roomService.listBlocks(hostelId!), enabled: !!hostelId });
}

export function useAllocations(activeOnly = true) {
  const { hostelId } = useCurrentUser();
  return useQuery({
    queryKey: qk.allocations(activeOnly),
    queryFn: () => roomService.listAllocations(hostelId!, activeOnly),
    enabled: !!hostelId,
  });
}

export function useMyAllocations() {
  const { profile } = useCurrentUser();
  return useQuery({ queryKey: qk.myAllocations, queryFn: () => roomService.myAllocations(profile.id) });
}

export function useAssets(roomId: string | null) {
  return useQuery({ queryKey: qk.assets(roomId ?? ''), queryFn: () => roomService.listAssets(roomId!), enabled: !!roomId });
}

export function useResidents() {
  const { hostelId } = useCurrentUser();
  return useQuery({
    queryKey: qk.residents,
    queryFn: () => profileService.listResidents(hostelId!),
    enabled: !!hostelId,
  });
}

export function useStaffList(enabled = true) {
  const { hostelId } = useCurrentUser();
  return useQuery({ queryKey: qk.staff, queryFn: () => staffService.listStaff(hostelId!), enabled: enabled && !!hostelId });
}

export function useMyStaffProfile() {
  const { profile } = useCurrentUser();
  return useQuery({ queryKey: qk.myStaffProfile, queryFn: () => staffService.myStaffProfile(profile.id) });
}

export function useInvitations() {
  const { hostelId } = useCurrentUser();
  return useQuery({ queryKey: qk.invitations, queryFn: () => staffService.listInvitations(hostelId!), enabled: !!hostelId });
}

export function useNotices() {
  const { hostelId } = useCurrentUser();
  return useQuery({ queryKey: qk.notices, queryFn: () => noticeService.list(hostelId!), enabled: !!hostelId });
}

export function useNotifications() {
  const { profile } = useCurrentUser();
  return useQuery({ queryKey: qk.notifications, queryFn: () => notificationService.list(profile.id) });
}

export function useReport(from: string, to: string) {
  return useQuery({ queryKey: qk.report(from, to), queryFn: () => reportService.getReport(from, to) });
}

export function useAudit(page: number, pageSize: number, entity?: string, search?: string) {
  const { hostelId } = useCurrentUser();
  return useQuery({
    queryKey: qk.audit(page, entity, search),
    queryFn: () => reportService.listAudit(hostelId!, { page, pageSize, entityType: entity, search }),
    enabled: !!hostelId,
    placeholderData: (prev) => prev,
  });
}
