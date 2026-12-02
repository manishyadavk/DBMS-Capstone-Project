import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Megaphone, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { useCurrentUser } from '../context/AuthContext';
import { useDirectory, useNotices } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { ConfirmDialog, PageHeader, SearchInput, Tabs } from '../components/ui/Misc';
import { Button, IconButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Menu } from '../components/ui/Menu';
import { Dialog } from '../components/ui/Dialog';
import { Checkbox, Field, Input, Select, Textarea } from '../components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { noticeService, type NoticeInput } from '../services/noticeService';
import { NOTICE_AUDIENCE, NOTICE_CATEGORY } from '../lib/constants';
import type { Notice, NoticeAudience, NoticeCategory } from '../lib/types';
import { cn, formatDate, formatDateTime, timeAgo } from '../lib/format';

function noticeState(n: Notice): 'live' | 'scheduled' | 'expired' {
  const now = Date.now();
  if (new Date(n.published_at).getTime() > now) return 'scheduled';
  if (n.expires_at && new Date(n.expires_at).getTime() <= now) return 'expired';
  return 'live';
}

export default function NoticesPage() {
  const { role } = useCurrentUser();
  const isWarden = role === 'warden';
  const notices = useNotices();
  const { nameOf } = useDirectory();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Notice | 'new' | null>(params.get('new') ? 'new' : null);
  const [deleting, setDeleting] = useState<Notice | null>(null);
  const [category, setCategory] = useState<NoticeCategory | 'all'>('all');
  const [view, setView] = useState<'live' | 'scheduled' | 'expired'>('live');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (params.get('new')) {
      setEditing('new');
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const keys = [['notices']];
  const togglePin = useAction((n: Notice) => noticeService.update(n.id, { is_pinned: !n.is_pinned }), {
    success: (_r, n) => (n.is_pinned ? 'Notice unpinned' : 'Notice pinned'),
    invalidate: keys,
  });
  const remove = useAction((n: Notice) => noticeService.remove(n.id), {
    success: 'Notice deleted',
    invalidate: keys,
    onSuccess: () => setDeleting(null),
  });

  const list = useMemo(() => notices.data ?? [], [notices.data]);
  const q = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      list
        .filter((n) => !isWarden || noticeState(n) === view)
        .filter((n) => category === 'all' || n.category === category)
        .filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)),
    [list, isWarden, view, category, q],
  );

  return (
    <>
      <PageHeader
        title="Notices & announcements"
        description={isWarden ? 'Publish announcements to residents, staff or everyone.' : 'Announcements from your hostel office.'}
        actions={
          isWarden && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEditing('new')}>
              New notice
            </Button>
          )
        }
      />
      <Card>
        {isWarden && (
          <div className="border-b border-line px-2 sm:px-3">
            <Tabs
              value={view}
              onChange={setView}
              items={[
                { value: 'live', label: 'Published', count: list.filter((n) => noticeState(n) === 'live').length },
                { value: 'scheduled', label: 'Scheduled', count: list.filter((n) => noticeState(n) === 'scheduled').length },
                { value: 'expired', label: 'Expired', count: list.filter((n) => noticeState(n) === 'expired').length },
              ]}
            />
          </div>
        )}
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:px-5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search notices" className="sm:w-72" />
          <Select value={category} onChange={(e) => setCategory(e.target.value as NoticeCategory | 'all')} aria-label="Category" className="sm:w-44">
            <option value="all">All categories</option>
            {(Object.keys(NOTICE_CATEGORY) as NoticeCategory[]).map((c) => (
              <option key={c} value={c}>
                {NOTICE_CATEGORY[c].label}
              </option>
            ))}
          </Select>
        </div>
        {notices.isLoading ? (
          <ListSkeleton rows={4} />
        ) : notices.isError ? (
          <ErrorState error={notices.error} onRetry={() => notices.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Megaphone />}
            title={q || category !== 'all' ? 'No notices match your filters' : isWarden ? `No ${view === 'live' ? 'published' : view} notices` : 'No notices right now'}
            action={isWarden && view === 'live' && !q ? <Button size="sm" icon={<Plus />} onClick={() => setEditing('new')}>New notice</Button> : undefined}
          />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((n) => (
              <li key={n.id} className={cn('px-4 py-4 sm:px-5', n.is_pinned && 'bg-brand-50/30')}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {n.is_pinned && <Pin className="size-3.5 text-brand-600" aria-label="Pinned" />}
                      <h2 className="text-[14.5px] font-semibold">{n.title}</h2>
                      <Badge tone={NOTICE_CATEGORY[n.category].tone}>{NOTICE_CATEGORY[n.category].label}</Badge>
                      {isWarden && <Badge tone="neutral">{NOTICE_AUDIENCE[n.audience]}</Badge>}
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-2">{n.content}</p>
                    <p className="mt-2 text-[12px] text-ink-4">
                      {nameOf(n.created_by, 'Hostel office')} · {noticeState(n) === 'scheduled' ? `publishes ${formatDateTime(n.published_at)}` : timeAgo(n.published_at)}
                      {n.expires_at && ` · ${noticeState(n) === 'expired' ? 'expired' : 'expires'} ${formatDate(n.expires_at)}`}
                    </p>
                  </div>
                  {isWarden && (
                    <Menu
                      trigger={({ toggle }) => (
                        <IconButton label={`Actions for ${n.title}`} size="sm" onClick={toggle}>
                          <MoreHorizontal />
                        </IconButton>
                      )}
                      items={[
                        { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(n) },
                        { label: n.is_pinned ? 'Unpin' : 'Pin to top', icon: n.is_pinned ? <PinOff /> : <Pin />, onSelect: () => togglePin.mutate(n) },
                        'divider',
                        { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(n) },
                      ]}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {isWarden && (
        <>
          <NoticeDialog notice={editing === 'new' ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
          <ConfirmDialog
            open={!!deleting}
            onClose={() => setDeleting(null)}
            title="Delete this notice?"
            description={`“${deleting?.title ?? ''}” will be removed for everyone.`}
            tone="danger"
            confirmLabel="Delete notice"
            loading={remove.isPending}
            onConfirm={() => deleting && remove.mutate(deleting)}
          />
        </>
      )}
    </>
  );
}

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function NoticeDialog({ open, onClose, notice }: { open: boolean; onClose: () => void; notice: Notice | null }) {
  const { hostelId } = useCurrentUser();
  const [form, setForm] = useState<NoticeInput>({
    title: '',
    content: '',
    category: 'general',
    audience: 'everyone',
    is_pinned: false,
    published_at: null,
    expires_at: null,
  });
  const [schedule, setSchedule] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    setSchedule(!!notice && new Date(notice.published_at).getTime() > Date.now());
    setForm(
      notice
        ? {
            title: notice.title,
            content: notice.content,
            category: notice.category,
            audience: notice.audience,
            is_pinned: notice.is_pinned,
            published_at: notice.published_at,
            expires_at: notice.expires_at,
          }
        : { title: '', content: '', category: 'general', audience: 'everyone', is_pinned: false, published_at: null, expires_at: null },
    );
  }, [open, notice]);

  const publishAt = schedule && form.published_at ? new Date(form.published_at) : new Date();
  const errors = {
    title: form.title.trim().length < 3 ? 'Enter a title (3+ characters).' : null,
    content: form.content.trim().length < 3 ? 'Write the notice content.' : null,
    published_at: schedule && !form.published_at ? 'Pick a publish time.' : null,
    expires_at: form.expires_at && new Date(form.expires_at) <= publishAt ? 'Expiry must be after the publish time.' : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = useAction(
    () => {
      const payload: NoticeInput = {
        ...form,
        title: form.title.trim(),
        content: form.content.trim(),
        published_at: schedule ? form.published_at : notice ? notice.published_at : null,
      };
      if (notice) {
        const { published_at, ...rest } = payload;
        return noticeService.update(notice.id, published_at ? { ...rest, published_at } : rest);
      }
      return noticeService.create(hostelId!, payload);
    },
    {
      success: notice ? 'Notice updated' : schedule ? 'Notice scheduled' : 'Notice published — recipients notified',
      invalidate: [['notices']],
      onSuccess: onClose,
    },
  );

  const set = <K extends keyof NoticeInput>(k: K, v: NoticeInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      icon={<Megaphone className="text-brand-600" />}
      title={notice ? 'Edit notice' : 'New notice'}
      description={notice ? 'Edits don’t re-send notifications.' : 'Recipients get an in-app notification when it publishes.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (valid) save.mutate(undefined); }}>
            {notice ? 'Save changes' : schedule ? 'Schedule notice' : 'Publish now'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Title" required error={touched ? errors.title : null}>
          {(id, d) => <Input id={id} aria-describedby={d} maxLength={150} value={form.title} invalid={touched && !!errors.title} onChange={(e) => set('title', e.target.value)} />}
        </Field>
        <Field label="Content" required error={touched ? errors.content : null}>
          {(id, d) => <Textarea id={id} aria-describedby={d} rows={6} maxLength={5000} value={form.content} invalid={touched && !!errors.content} onChange={(e) => set('content', e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            {(id) => (
              <Select id={id} value={form.category} onChange={(e) => set('category', e.target.value as NoticeCategory)}>
                {(Object.keys(NOTICE_CATEGORY) as NoticeCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {NOTICE_CATEGORY[c].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Audience">
            {(id) => (
              <Select id={id} value={form.audience} onChange={(e) => set('audience', e.target.value as NoticeAudience)}>
                {(Object.keys(NOTICE_AUDIENCE) as NoticeAudience[]).map((a) => (
                  <option key={a} value={a}>
                    {NOTICE_AUDIENCE[a]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="space-y-3 rounded-lg border border-line p-3">
          <Checkbox label="Pin to the top" checked={form.is_pinned} onChange={(e) => set('is_pinned', e.target.checked)} />
          {!notice || new Date(notice.published_at).getTime() > Date.now() ? (
            <Checkbox label="Schedule for later" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            {schedule && (
              <Field label="Publish at" required error={touched ? errors.published_at : null}>
                {(id) => (
                  <Input id={id} type="datetime-local" value={toLocalInput(form.published_at)}
                    onChange={(e) => set('published_at', e.target.value ? new Date(e.target.value).toISOString() : null)} />
                )}
              </Field>
            )}
            <Field label="Expires (optional)" error={touched ? errors.expires_at : null}>
              {(id) => (
                <Input id={id} type="datetime-local" value={toLocalInput(form.expires_at)}
                  onChange={(e) => set('expires_at', e.target.value ? new Date(e.target.value).toISOString() : null)} />
              )}
            </Field>
          </div>
          {schedule && <p className="text-[12px] text-ink-3">Scheduled notices become visible at the publish time. Notifications are only sent for notices published immediately.</p>}
        </div>
      </div>
    </Dialog>
  );
}
