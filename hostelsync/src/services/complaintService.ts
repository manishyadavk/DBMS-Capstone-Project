import { supabase } from '../lib/supabase';
import type {
  Complaint,
  ComplaintAttachment,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
} from '../lib/types';
import { check, unwrap } from './client';
import { storageService } from './storageService';

const SELECT = '*, room:rooms(room_number)';

export interface NewComplaintInput {
  hostel_id: string;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  room_id?: string | null;
}

export const complaintService = {
  async list(opts: { statuses?: ComplaintStatus[]; limit?: number } = {}): Promise<Complaint[]> {
    let q = supabase.from('complaints').select(SELECT).order('created_at', { ascending: false });
    if (opts.statuses?.length) q = q.in('status', opts.statuses);
    return unwrap<Complaint[]>(await q.limit(opts.limit ?? 300));
  },

  async get(id: string): Promise<Complaint | null> {
    return unwrap<Complaint | null>(await supabase.from('complaints').select(SELECT).eq('id', id).maybeSingle());
  },

  async updates(id: string): Promise<ComplaintUpdate[]> {
    return unwrap<ComplaintUpdate[]>(
      await supabase.from('complaint_updates').select('*').eq('complaint_id', id).order('created_at'),
    );
  },

  async attachments(id: string): Promise<ComplaintAttachment[]> {
    return unwrap<ComplaintAttachment[]>(
      await supabase.from('complaint_attachments').select('*').eq('complaint_id', id).order('uploaded_at'),
    );
  },

  /**
   * The database forces hostel, reporter, room (for residents) and initial
   * status, so these values cannot be spoofed from the client.
   */
  async create(input: NewComplaintInput, photos: File[] = []): Promise<{ complaint: Complaint; failedUploads: number }> {
    const complaint = unwrap<Complaint>(
      await supabase
        .from('complaints')
        .insert({
          hostel_id: input.hostel_id,
          category: input.category,
          title: input.title.trim(),
          description: input.description.trim(),
          priority: input.priority,
          room_id: input.room_id ?? null,
        })
        .select(SELECT)
        .single(),
    );
    let failedUploads = 0;
    for (const file of photos) {
      try {
        await complaintService.addPhoto(complaint.id, file);
      } catch {
        failedUploads += 1;
      }
    }
    return { complaint, failedUploads };
  },

  async addPhoto(complaintId: string, file: File) {
    const path = await storageService.uploadImage('complaint-photos', complaintId, file);
    const res = await supabase.from('complaint_attachments').insert({ complaint_id: complaintId, photo_path: path });
    if (res.error) {
      await storageService.remove('complaint-photos', [path]).catch(() => undefined);
      throw res.error;
    }
  },

  async update(
    id: string,
    opts: { status?: ComplaintStatus; message?: string; assignedTo?: string; priority?: ComplaintPriority },
  ) {
    check(
      await supabase.rpc('update_complaint', {
        p_complaint: id,
        p_status: opts.status ?? null,
        p_message: opts.message?.trim() || null,
        p_assigned_to: opts.assignedTo ?? null,
        p_priority: opts.priority ?? null,
      }),
    );
  },

  async comment(id: string, message: string) {
    check(await supabase.rpc('add_complaint_comment', { p_complaint: id, p_message: message }));
  },
};
