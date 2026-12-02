import { supabase } from '../lib/supabase';
import type { AuditLog, HostelReport } from '../lib/types';
import { unwrap } from './client';

export const reportService = {
  async getReport(from: string, to: string): Promise<HostelReport> {
    return unwrap<HostelReport>(await supabase.rpc('get_hostel_report', { p_from: from, p_to: to }));
  },

  async listAudit(
    hostelId: string,
    opts: { page: number; pageSize: number; entityType?: string; search?: string },
  ): Promise<{ rows: AuditLog[]; total: number }> {
    let q = supabase
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .eq('hostel_id', hostelId)
      .order('created_at', { ascending: false })
      .range(opts.page * opts.pageSize, opts.page * opts.pageSize + opts.pageSize - 1);
    if (opts.entityType) q = q.eq('entity_type', opts.entityType);
    if (opts.search) q = q.ilike('action', `%${opts.search}%`);
    const res = await q;
    if (res.error) throw res.error;
    return { rows: (res.data ?? []) as AuditLog[], total: res.count ?? 0 };
  },
};
