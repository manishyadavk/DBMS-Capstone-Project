import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { AppNotification } from '../lib/types';
import { useToast } from '../components/ui/Toast';

/**
 * Live updates: new notifications (with a toast) and changes to cleaning tasks
 * and complaints. Realtime respects RLS, so users only receive rows they can read.
 */
export function useRealtime(userId: string) {
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase
      .channel(`hostelsync:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as AppNotification;
          qc.invalidateQueries({ queryKey: ['notifications'] });
          toast.show({
            title: n.title,
            description: n.message,
            tone: n.type === 'urgent' ? 'danger' : n.type === 'success' ? 'success' : n.type === 'warning' ? 'warning' : 'info',
          });
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () =>
        qc.invalidateQueries({ queryKey: ['notifications'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cleaning_tasks' }, (payload) => {
        const id = (payload.new as { id?: string })?.id ?? (payload.old as { id?: string })?.id;
        qc.invalidateQueries({ queryKey: ['tasks'] });
        if (id) qc.invalidateQueries({ queryKey: ['task', id] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, (payload) => {
        const id = (payload.new as { id?: string })?.id;
        qc.invalidateQueries({ queryKey: ['complaints'] });
        if (id) qc.invalidateQueries({ queryKey: ['complaint', id] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc, toast]);
}
