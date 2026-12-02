import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarPlus, Sparkles } from 'lucide-react';
import { useCurrentUser } from '../context/AuthContext';
import { useDirectory, useTasks } from '../hooks/queries';
import { PageHeader, SearchInput, Tabs } from '../components/ui/Misc';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Select } from '../components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { TaskRow } from '../components/cleaning/shared';
import { TaskDetailSheet } from '../components/cleaning/TaskDetailSheet';
import { ScheduleTaskDialog } from '../components/cleaning/CleaningDialogs';
import type { CleaningStatus, CleaningTask, Role } from '../lib/types';
import { toISODate } from '../lib/format';

interface TabDef {
  value: string;
  label: string;
  statuses: CleaningStatus[] | null;
  empty: string;
}

const TABS: Record<Role, TabDef[]> = {
  resident: [
    { value: 'review', label: 'Needs your review', statuses: ['awaiting_verification'], empty: 'Nothing to verify right now.' },
    { value: 'upcoming', label: 'Upcoming', statuses: ['scheduled', 'reclean_scheduled', 'in_progress'], empty: 'No upcoming cleaning scheduled for your room.' },
    { value: 'history', label: 'History', statuses: ['verified', 'disputed', 'cancelled'], empty: 'Your cleaning history will appear here.' },
  ],
  staff: [
    { value: 'active', label: 'To do', statuses: ['scheduled', 'reclean_scheduled', 'in_progress'], empty: 'No open tasks assigned to you.' },
    { value: 'awaiting', label: 'Awaiting verification', statuses: ['awaiting_verification'], empty: 'No tasks waiting on residents.' },
    { value: 'disputed', label: 'Disputed', statuses: ['disputed'], empty: 'No disputed tasks.' },
    { value: 'done', label: 'Verified', statuses: ['verified'], empty: 'Verified tasks will appear here.' },
  ],
  warden: [
    { value: 'awaiting', label: 'Awaiting verification', statuses: ['awaiting_verification'], empty: 'No tasks are waiting for residents.' },
    { value: 'disputed', label: 'Disputed', statuses: ['disputed'], empty: 'No open disputes. Nice.' },
    { value: 'open', label: 'Open', statuses: ['scheduled', 'reclean_scheduled', 'in_progress'], empty: 'No open tasks. Schedule cleaning to get started.' },
    { value: 'verified', label: 'Verified', statuses: ['verified'], empty: 'No verified tasks in this period.' },
    { value: 'all', label: 'All', statuses: null, empty: 'No cleaning tasks in this period.' },
  ],
};

const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export default function CleaningPage() {
  const { role } = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const tabs = TABS[role];
  const tab = tabs.find((t) => t.value === params.get('tab')) ?? tabs[0];
  const taskId = params.get('task');
  const [search, setSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState('');
  const [range, setRange] = useState(role === 'warden' ? '30' : 'all');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const { nameOf, staff } = useDirectory();

  const from = useMemo(() => {
    if (range === 'all') return undefined;
    const d = new Date();
    d.setDate(d.getDate() - Number(range));
    return toISODate(d);
  }, [range]);

  const tasks = useTasks({ from });

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of tabs) c[t.value] = (tasks.data ?? []).filter((x) => !t.statuses || t.statuses.includes(x.status)).length;
    return c;
  }, [tasks.data, tabs]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (tasks.data ?? [])
      .filter((t) => !tab.statuses || tab.statuses.includes(t.status))
      .filter((t) => !staffFilter || t.assigned_staff_id === staffFilter)
      .filter(
        (t) =>
          !q ||
          t.task_code.toLowerCase().includes(q) ||
          (t.room?.room_number ?? '').toLowerCase().includes(q) ||
          t.service_type.toLowerCase().includes(q) ||
          nameOf(t.assigned_staff_id, '').toLowerCase().includes(q),
      );
    // Open work: soonest first. History: newest first.
    const upcoming = tab.statuses?.every((s) => ['scheduled', 'reclean_scheduled', 'in_progress'].includes(s));
    return upcoming ? [...list].sort(byScheduleAsc) : list;
  }, [tasks.data, tab, staffFilter, search, nameOf]);

  const setTab = (v: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', v);
    setParams(next, { replace: true });
  };
  const openTask = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('task', id);
    else next.delete('task');
    setParams(next);
  };

  const title = role === 'resident' ? 'Room cleaning' : role === 'staff' ? 'Task history' : 'Cleaning operations';
  const description =
    role === 'resident'
      ? 'Review completed cleaning, verify it or raise a dispute.'
      : role === 'staff'
        ? 'All cleaning tasks assigned to you.'
        : 'Schedule, monitor and resolve cleaning across your hostel.';

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          role === 'warden' && (
            <Button variant="primary" icon={<CalendarPlus />} onClick={() => setScheduleOpen(true)}>
              Schedule cleaning
            </Button>
          )
        }
      />
      <Card>
        <div className="border-b border-line px-2 sm:px-3">
          <Tabs items={tabs.map((t) => ({ value: t.value, label: t.label, count: counts[t.value] }))} value={tab.value} onChange={setTab} />
        </div>
        {role !== 'resident' && (
          <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:px-5">
            <SearchInput value={search} onChange={setSearch} placeholder="Search room, task or staff" className="sm:w-72" />
            {role === 'warden' && (
              <Select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} aria-label="Filter by staff" className="sm:w-48">
                <option value="">All staff</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </Select>
            )}
            <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range" className="sm:ml-auto sm:w-40">
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </div>
        )}
        {tasks.isLoading ? (
          <ListSkeleton rows={5} />
        ) : tasks.isError ? (
          <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Sparkles />}
            title={search || staffFilter ? 'No tasks match your filters' : tab.empty}
            description={
              role === 'resident' && tab.value === 'upcoming'
                ? 'When the warden schedules cleaning for your room it shows up here.'
                : undefined
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {visible.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                staffName={nameOf(t.assigned_staff_id, 'Unassigned')}
                showStaff={role !== 'staff'}
                highlight={role === 'resident' && t.status === 'awaiting_verification'}
                onOpen={() => openTask(t.id)}
              />
            ))}
          </div>
        )}
      </Card>
      <TaskDetailSheet taskId={taskId} onClose={() => openTask(null)} />
      {role === 'warden' && <ScheduleTaskDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} />}
    </>
  );
}

function byScheduleAsc(a: CleaningTask, b: CleaningTask) {
  return (a.scheduled_date + (a.scheduled_time ?? '')).localeCompare(b.scheduled_date + (b.scheduled_time ?? ''));
}
