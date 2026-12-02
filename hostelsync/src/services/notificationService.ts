import { supabase } from '../lib/supabase';
import type { AppNotification } from '../lib/types';
import { check, unwrap } from './client';

export const notificationService = {
  async list(userId: string, limit = 100): Promise<AppNotification[]> {
    return unwrap<AppNotification[]>(
      await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit),
    );
  },

  async markRead(id: string) {
    check(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id));
  },

  async markAllRead() {
    check(await supabase.rpc('mark_all_notifications_read'));
  },

  async remove(id: string) {
    check(await supabase.from('notifications').delete().eq('id', id));
  },
};
