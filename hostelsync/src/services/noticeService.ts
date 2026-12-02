import { supabase } from '../lib/supabase';
import type { Notice, NoticeAudience, NoticeCategory } from '../lib/types';
import { check, unwrap } from './client';

export interface NoticeInput {
  title: string;
  content: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  is_pinned: boolean;
  published_at: string | null;
  expires_at: string | null;
}

export const noticeService = {
  /** RLS hides unpublished/expired notices and other audiences from non-wardens. */
  async list(hostelId: string): Promise<Notice[]> {
    return unwrap<Notice[]>(
      await supabase
        .from('notices')
        .select('*')
        .eq('hostel_id', hostelId)
        .order('is_pinned', { ascending: false })
        .order('published_at', { ascending: false })
        .limit(200),
    );
  },

  async create(hostelId: string, input: NoticeInput): Promise<Notice> {
    const { published_at, ...rest } = input;
    return unwrap<Notice>(
      await supabase
        .from('notices')
        .insert({ ...rest, hostel_id: hostelId, ...(published_at ? { published_at } : {}) })
        .select('*')
        .single(),
    );
  },

  async update(id: string, input: Partial<NoticeInput>): Promise<Notice> {
    return unwrap<Notice>(await supabase.from('notices').update(input).eq('id', id).select('*').single());
  },

  async remove(id: string) {
    check(await supabase.from('notices').delete().eq('id', id));
  },
};
