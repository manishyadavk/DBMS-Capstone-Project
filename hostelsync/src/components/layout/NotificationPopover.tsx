import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { BellOff, CheckCheck } from 'lucide-react';
import { useCurrentUser } from '../../context/AuthContext';
import { qk, useNotifications } from '../../hooks/queries';
import { useAction } from '../../hooks/useAction';
import { notificationService } from '../../services/notificationService';
import { notificationHref } from '../../lib/notificationLinks';
import { Button } from '../ui/Button';
import { EmptyState, ListSkeleton } from '../ui/States';
import { NotificationIcon } from '../NotificationIcon';
import { cn, timeAgo } from '../../lib/format';

export function NotificationPopover({
  trigger,
}: {
  trigger: (unread: number, toggle: () => void, open: boolean) => ReactNode;
}) {
  const { role } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { data, isLoading } = useNotifications();
  const unread = data?.filter((n) => !n.read_at).length ?? 0;
  const markAll = useAction(() => notificationService.markAllRead(), { invalidate: [qk.notifications] });
  const markOne = useAction((id: string) => notificationService.markRead(id), { invalidate: [qk.notifications] });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = (data ?? []).slice(0, 8);

  return (
    <div ref={ref} className="relative">
      {trigger(unread, () => setOpen((o) => !o), open)}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
            className="fixed inset-x-3 top-14 z-30 overflow-hidden rounded-xl border border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-1.5 sm:w-[380px]"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[13.5px] font-semibold">Notifications</p>
              <Button size="sm" variant="ghost" icon={<CheckCheck />} disabled={!unread} loading={markAll.isPending} onClick={() => markAll.mutate(undefined)}>
                Mark all read
              </Button>
            </div>
            <div className="scrollbar-thin max-h-[420px] overflow-y-auto">
              {isLoading ? (
                <ListSkeleton rows={3} />
              ) : items.length === 0 ? (
                <EmptyState compact icon={<BellOff />} title="You’re all caught up" description="New activity will show up here." />
              ) : (
                <ul className="divide-y divide-line">
                  {items.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.read_at) markOne.mutate(n.id);
                          setOpen(false);
                          navigate(notificationHref(n, role));
                        }}
                        className={cn('flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle', !n.read_at && 'bg-brand-50/40')}
                      >
                        <NotificationIcon type={n.type} />
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-[13px] leading-5', n.read_at ? 'text-ink-2' : 'font-medium text-ink')}>{n.title}</p>
                          <p className="line-clamp-2 text-[12.5px] text-ink-3">{n.message}</p>
                          <p className="mt-1 text-[11.5px] text-ink-4">{timeAgo(n.created_at)}</p>
                        </div>
                        {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
              className="block w-full border-t border-line py-2.5 text-center text-[13px] font-medium text-brand-600 hover:bg-subtle"
            >
              View all notifications
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
