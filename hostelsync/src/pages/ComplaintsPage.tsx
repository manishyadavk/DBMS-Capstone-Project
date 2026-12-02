import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Wrench } from 'lucide-react';
import { useCurrentUser } from '../context/AuthContext';
import { useComplaints, useDirectory } from '../hooks/queries';
import { PageHeader, SearchInput, Tabs } from '../components/ui/Misc';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Select } from '../components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { ComplaintRow } from '../components/complaints/shared';
import { ComplaintDialog } from '../components/complaints/ComplaintDialog';
import { ComplaintDetailSheet } from '../components/complaints/ComplaintDetailSheet';
import { COMPLAINT_CATEGORY, COMPLAINT_PRIORITY } from '../lib/constants';
import type { Complaint, ComplaintCategory, ComplaintPriority, Role } from '../lib/types';

type Pred = (c: Complaint, me: string) => boolean;
const isOpen = (c: Complaint) => !['resolved', 'closed'].includes(c.status);

const TABS: Record<Role, { value: string; label: string; pred: Pred; empty: string }[]> = {
  resident: [
    { value: 'open', label: 'Open', pred: (c) => isOpen(c), empty: 'You have no open complaints.' },
    { value: 'closed', label: 'Resolved', pred: (c) => !isOpen(c), empty: 'Resolved complaints will appear here.' },
  ],
  staff: [
    { value: 'assigned', label: 'Assigned to me', pred: (c, me) => c.assigned_to === me && isOpen(c), empty: 'No open maintenance jobs assigned to you.' },
    { value: 'reported', label: 'Reported by me', pred: (c, me) => c.resident_id === me, empty: 'Issues you report appear here.' },
    { value: 'done', label: 'Completed', pred: (c, me) => c.assigned_to === me && !isOpen(c), empty: 'Completed jobs appear here.' },
  ],
  warden: [
    { value: 'open', label: 'Open', pred: (c) => isOpen(c), empty: 'No open complaints.' },
    { value: 'unassigned', label: 'Unassigned', pred: (c) => isOpen(c) && !c.assigned_to, empty: 'Every open complaint has an assignee.' },
    { value: 'closed', label: 'Resolved & closed', pred: (c) => !isOpen(c), empty: 'No resolved complaints yet.' },
    { value: 'all', label: 'All', pred: () => true, empty: 'No complaints yet.' },
  ],
};

const PRIORITY_ORDER: Record<ComplaintPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export default function ComplaintsPage() {
  const { role, profile } = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const tabs = TABS[role];
  const tab = tabs.find((t) => t.value === params.get('tab')) ?? tabs[0];
  const complaintId = params.get('id');
  const [newOpen, setNewOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ComplaintCategory | ''>('');
  const [priority, setPriority] = useState<ComplaintPriority | ''>('');
  const [sort, setSort] = useState<'newest' | 'priority'>(role === 'warden' ? 'priority' : 'newest');
  const complaints = useComplaints();
  const { nameOf } = useDirectory();

  const counts = useMemo(
    () => Object.fromEntries(tabs.map((t) => [t.value, (complaints.data ?? []).filter((c) => t.pred(c, profile.id)).length])),
    [complaints.data, tabs, profile.id],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (complaints.data ?? [])
      .filter((c) => tab.pred(c, profile.id))
      .filter((c) => !category || c.category === category)
      .filter((c) => !priority || c.priority === priority)
      .filter(
        (c) =>
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.ticket_number.toLowerCase().includes(q) ||
          (c.room?.room_number ?? '').toLowerCase().includes(q) ||
          nameOf(c.resident_id, '').toLowerCase().includes(q),
      );
    return sort === 'priority'
      ? [...list].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.created_at.localeCompare(a.created_at))
      : list;
  }, [complaints.data, tab, profile.id, category, priority, search, sort, nameOf]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === 'tab' });
  };

  return (
    <>
      <PageHeader
        title={role === 'staff' ? 'Maintenance jobs' : 'Complaints & maintenance'}
        description={
          role === 'resident'
            ? 'Report problems in your room and follow them until they’re fixed.'
            : role === 'staff'
              ? 'Maintenance work assigned to you and issues you’ve reported.'
              : 'Triage, assign and resolve maintenance requests.'
        }
        actions={
          role !== 'warden' && (
            <Button variant="primary" icon={<Plus />} onClick={() => setNewOpen(true)} disabled={!profile.hostel_id}>
              {role === 'staff' ? 'Report issue' : 'Raise complaint'}
            </Button>
          )
        }
      />
      <Card>
        <div className="border-b border-line px-2 sm:px-3">
          <Tabs items={tabs.map((t) => ({ value: t.value, label: t.label, count: counts[t.value] }))} value={tab.value} onChange={(v) => setParam('tab', v)} />
        </div>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search title, ticket or room" className="sm:w-64" />
          <Select value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory | '')} aria-label="Filter by category" className="sm:w-44">
            <option value="">All categories</option>
            {(Object.keys(COMPLAINT_CATEGORY) as ComplaintCategory[]).map((c) => (
              <option key={c} value={c}>
                {COMPLAINT_CATEGORY[c]}
              </option>
            ))}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as ComplaintPriority | '')} aria-label="Filter by priority" className="sm:w-36">
            <option value="">All priorities</option>
            {(Object.keys(COMPLAINT_PRIORITY) as ComplaintPriority[]).map((p) => (
              <option key={p} value={p}>
                {COMPLAINT_PRIORITY[p].label}
              </option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'priority')} aria-label="Sort" className="sm:ml-auto sm:w-40">
            <option value="priority">Sort: priority</option>
            <option value="newest">Sort: newest</option>
          </Select>
        </div>
        {complaints.isLoading ? (
          <ListSkeleton rows={5} />
        ) : complaints.isError ? (
          <ErrorState error={complaints.error} onRetry={() => complaints.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Wrench />}
            title={search || category || priority ? 'No complaints match your filters' : tab.empty}
            action={
              role === 'resident' && !search && tab.value === 'open' ? (
                <Button size="sm" icon={<Plus />} onClick={() => setNewOpen(true)} disabled={!profile.hostel_id}>
                  Raise complaint
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {visible.map((c) => (
              <ComplaintRow
                key={c.id}
                complaint={c}
                reporter={role === 'warden' ? nameOf(c.resident_id, '') || undefined : undefined}
                assignee={role !== 'staff' && c.assigned_to ? nameOf(c.assigned_to) : undefined}
                onOpen={() => setParam('id', c.id)}
              />
            ))}
          </div>
        )}
      </Card>
      <ComplaintDetailSheet complaintId={complaintId} onClose={() => setParam('id', null)} />
      <ComplaintDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={(id) => setParam('id', id)} />
    </>
  );
}
