import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, Check, CheckCheck, Trash2 } from 'lucide-react';
import { useCurrentUser } from '../context/AuthContext';
import { qk, useNotifications } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { PageHeader, Tabs } from '../components/ui/Misc';
import { Button, IconButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { NotificationIcon } from '../components/NotificationIcon';
import { notificationService } from '../services/notificationService';
import { notificationHref } from '../lib/notificationLinks';
import { cn, formatDateTime, timeAgo } from '../lib/format';

type Filter = 'all' | 'unread' | 'urgent';

export default function NotificationsPage() {
  const { role } = useCurrentUser();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const [filter, setFilter] = useState<Filter>('all');
  const list = notifications.data ?? [];
  const unread = list.filter((n) => !n.read_at);
  const visible = filter === 'unread' ? unread : filter === 'urgent' ? list.filter((n) => n.type === 'urgent') : list;

  const markAll = useAction(() => notificationService.markAllRead(), { success: 'All notifications marked as read', invalidate: [qk.notifications] });
  const markOne = useAction(notificationService.markRead, { invalidate: [qk.notifications] });
  const remove = useAction(notificationService.remove, { invalidate: [qk.notifications] });

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about your cleaning, complaints and notices."
        actions={
          <Button icon={<CheckCheck />} disabled={!unread.length} loading={markAll.isPending} onClick={() => markAll.mutate(undefined)}>
            Mark all as read
          </Button>
        }
      />
      <Card>
        <div className="border-b border-line px-2 sm:px-3">
          <Tabs<Filter>
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'all', label: 'All', count: list.length },
              { value: 'unread', label: 'Unread', count: unread.length },
              { value: 'urgent', label: 'Urgent', count: list.filter((n) => n.type === 'urgent').length },
            ]}
          />
        </div>
        {notifications.isLoading ? (
          <ListSkeleton rows={6} />
        ) : notifications.isError ? (
          <ErrorState error={notifications.error} onRetry={() => notifications.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState icon={<BellOff />} title={filter === 'unread' ? 'No unread notifications' : 'No notifications'} description="You’ll be notified about activity that involves you." />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((n) => (
              <li key={n.id} className={cn('group flex items-start gap-3 px-4 py-3.5 sm:px-5', !n.read_at && 'bg-brand-50/40')}>
                <NotificationIcon type={n.type} />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    if (!n.read_at) markOne.mutate(n.id);
                    navigate(notificationHref(n, role));
                  }}
                >
                  <p className={cn('text-[13.5px]', n.read_at ? 'text-ink-2' : 'font-semibold text-ink')}>{n.title}</p>
                  <p className="mt-0.5 text-[13px] text-ink-3">{n.message}</p>
                  <p className="mt-1 text-[11.5px] text-ink-4" title={formatDateTime(n.created_at)}>
                    {timeAgo(n.created_at)}
                  </p>
                </button>
                <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  {!n.read_at && (
                    <IconButton label="Mark as read" size="sm" onClick={() => markOne.mutate(n.id)}>
                      <Check />
                    </IconButton>
                  )}
                  <IconButton label="Delete notification" size="sm" onClick={() => remove.mutate(n.id)}>
                    <Trash2 />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
