import { supabase } from '../lib/supabase';
import type {
  ChecklistItem,
  CleaningEvidence,
  CleaningStatus,
  CleaningTask,
  CleaningTaskEvent,
  EvidenceKind,
} from '../lib/types';
import { check, unwrap } from './client';
import { storageService } from './storageService';

const TASK_SELECT = '*, room:rooms(room_number, floor, block:blocks(block_code))';

export interface TaskFilters {
  statuses?: CleaningStatus[];
  staffId?: string;
  roomId?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export interface NewTaskInput {
  hostel_id: string;
  room_id: string;
  assigned_staff_id: string | null;
  service_type: string;
  scheduled_date: string;
  scheduled_time: string | null;
  checklist?: { label: string }[];
}

export const cleaningService = {
  /** RLS returns only the tasks the caller is allowed to see. */
  async listTasks(filters: TaskFilters = {}): Promise<CleaningTask[]> {
    let q = supabase
      .from('cleaning_tasks')
      .select(TASK_SELECT)
      .order('scheduled_date', { ascending: false })
      .order('scheduled_time', { ascending: true, nullsFirst: false });
    if (filters.statuses?.length) q = q.in('status', filters.statuses);
    if (filters.staffId) q = q.eq('assigned_staff_id', filters.staffId);
    if (filters.roomId) q = q.eq('room_id', filters.roomId);
    if (filters.from) q = q.gte('scheduled_date', filters.from);
    if (filters.to) q = q.lte('scheduled_date', filters.to);
    q = q.limit(filters.limit ?? 300);
    return unwrap<CleaningTask[]>(await q);
  },

  async getTask(id: string): Promise<CleaningTask | null> {
    return unwrap<CleaningTask | null>(
      await supabase.from('cleaning_tasks').select(TASK_SELECT).eq('id', id).maybeSingle(),
    );
  },

  async getEvents(taskId: string): Promise<CleaningTaskEvent[]> {
    return unwrap<CleaningTaskEvent[]>(
      await supabase.from('cleaning_task_events').select('*').eq('task_id', taskId).order('created_at'),
    );
  },

  async getEvidence(taskId: string): Promise<CleaningEvidence[]> {
    return unwrap<CleaningEvidence[]>(
      await supabase.from('cleaning_evidence').select('*').eq('task_id', taskId).order('uploaded_at'),
    );
  },

  async createTask(input: NewTaskInput): Promise<CleaningTask> {
    return unwrap<CleaningTask>(
      await supabase
        .from('cleaning_tasks')
        .insert({ ...input, checklist: input.checklist ?? [] })
        .select(TASK_SELECT)
        .single(),
    );
  },

  /** Warden: reassign / reschedule an open task. */
  async updateTask(
    id: string,
    patch: Partial<Pick<CleaningTask, 'assigned_staff_id' | 'scheduled_date' | 'scheduled_time' | 'service_type'>> & {
      checklist?: { label: string }[];
    },
  ) {
    check(await supabase.from('cleaning_tasks').update(patch).eq('id', id));
  },

  async start(id: string) {
    check(await supabase.rpc('start_cleaning_task', { p_task: id }));
  },

  async saveProgress(id: string, doneIds: string[], notes?: string | null): Promise<ChecklistItem[]> {
    return unwrap<ChecklistItem[]>(
      await supabase.rpc('save_cleaning_progress', { p_task: id, p_done_ids: doneIds, p_staff_notes: notes ?? null }),
    );
  },

  async submit(id: string, notes?: string | null) {
    check(await supabase.rpc('submit_cleaning_task', { p_task: id, p_staff_notes: notes ?? null }));
  },

  async verify(id: string, note?: string) {
    check(await supabase.rpc('verify_cleaning_task', { p_task: id, p_note: note || null }));
  },

  async dispute(id: string, reason: string, details: string) {
    check(await supabase.rpc('dispute_cleaning_task', { p_task: id, p_reason: reason, p_details: details }));
  },

  async resolveDispute(
    id: string,
    action: 'reclean' | 'dismiss',
    opts: { note?: string; staffId?: string | null; date?: string | null; time?: string | null },
  ) {
    check(
      await supabase.rpc('resolve_cleaning_dispute', {
        p_task: id,
        p_action: action,
        p_note: opts.note || null,
        p_staff: opts.staffId || null,
        p_date: opts.date || null,
        p_time: opts.time || null,
      }),
    );
  },

  async overrideVerification(id: string, note: string) {
    check(await supabase.rpc('warden_override_verification', { p_task: id, p_note: note }));
  },

  async cancel(id: string, note?: string) {
    check(await supabase.rpc('cancel_cleaning_task', { p_task: id, p_note: note || null }));
  },

  async remind(id: string) {
    check(await supabase.rpc('send_verification_reminder', { p_task: id }));
  },

  /** Upload to Storage first, then record the path. Cleans up the file if the row insert fails. */
  async addEvidence(taskId: string, file: File, kind: EvidenceKind, caption?: string): Promise<CleaningEvidence> {
    const path = await storageService.uploadImage('cleaning-evidence', taskId, file);
    const res = await supabase
      .from('cleaning_evidence')
      .insert({ task_id: taskId, photo_path: path, kind, caption: caption?.trim() || null })
      .select('*')
      .single();
    if (res.error) {
      await storageService.remove('cleaning-evidence', [path]).catch(() => undefined);
      throw res.error;
    }
    return res.data as CleaningEvidence;
  },

  async removeEvidence(evidence: CleaningEvidence) {
    check(await supabase.from('cleaning_evidence').delete().eq('id', evidence.id));
    await storageService.remove('cleaning-evidence', [evidence.photo_path]).catch(() => undefined);
  },
};
