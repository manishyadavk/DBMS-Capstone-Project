import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Megaphone, Pin } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ListSkeleton } from '../../components/ui/States';
import { useNotices } from '../../hooks/queries';
import { NOTICE_CATEGORY } from '../../lib/constants';
import { timeAgo } from '../../lib/format';

export function greeting(name: string) {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name.split(' ')[0]}`;
}

export const todayLong = () =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

export function ViewAll({ to, children = 'View all' }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-600 hover:text-brand-700">
      {children}
      <ArrowRight className="size-3.5" />
    </Link>
  );
}

export function RecentNotices({ limit = 3 }: { limit?: number }) {
  const notices = useNotices();
  const items = (notices.data ?? []).slice(0, limit);
  return (
    <Card>
      <CardHeader title="Notices" icon={<Megaphone />} action={<ViewAll to="/notices" />} />
      {notices.isLoading ? (
        <ListSkeleton rows={2} />
      ) : items.length === 0 ? (
        <EmptyState compact title="No notices" description="Announcements from the warden will appear here." />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((n) => (
            <li key={n.id}>
              <Link to="/notices" className="block px-4 py-3 hover:bg-subtle/60 sm:px-5">
                <div className="flex items-center gap-2">
                  {n.is_pinned && <Pin className="size-3.5 shrink-0 text-brand-600" aria-label="Pinned" />}
                  <p className="truncate text-[13.5px] font-medium">{n.title}</p>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-3">{n.content}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge tone={NOTICE_CATEGORY[n.category].tone}>{NOTICE_CATEGORY[n.category].label}</Badge>
                  <span className="text-[11.5px] text-ink-4">{timeAgo(n.published_at)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
