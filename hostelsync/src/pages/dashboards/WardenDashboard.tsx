import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BedDouble,
  CalendarPlus,
  ClipboardCheck,
  Flag,
  History,
  Megaphone,
  Siren,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { useCurrentUser } from '../../context/AuthContext';
import { useAudit, useComplaints, useDirectory, useResidents, useRooms, useStaffList, useTasks } from '../../hooks/queries';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState, ListSkeleton } from '../../components/ui/States';
import { Avatar, PageHeader, Progress, StatCard } from '../../components/ui/Misc';
import { TaskRow } from '../../components/cleaning/shared';
import { TaskDetailSheet } from '../../components/cleaning/TaskDetailSheet';
import { ScheduleTaskDialog } from '../../components/cleaning/CleaningDialogs';
import { PriorityBadge } from '../../components/complaints/shared';
import { ViewAll, greeting, todayLong } from './common';
import { describeAudit } from '../../lib/audit';
import { CLEANING_STATUS, SHIFT } from '../../lib/constants';
import { cn, timeAgo, todayISO, toISODate } from '../../lib/format';

export function WardenDashboard() {
  const { profile, hostel } = useCurrentUser();
  const navigate = useNavigate();
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const from = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return toISODate(d);
  }, []);
  const tasks = useTasks({ from });
  const rooms = useRooms();
  const complaints = useComplaints();
  const residents = useResidents();
  const staffList = useStaffList();
  const audit = useAudit(0, 8);
  const { nameOf } = useDirectory();

  const today = todayISO();
  const all = tasks.data ?? [];
  const todays = all.filter((t) => t.scheduled_date === today && t.status !== 'cancelled');
  const awaiting = all.filter((t) => t.status === 'awaiting_verification');
  const disputed = all.filter((t) => t.status === 'disputed');
  const stale = awaiting.filter((t) => t.completed_at && Date.now() - new Date(t.completed_at).getTime() > 4 * 3600_000);
  const openComplaints = (complaints.data ?? []).filter((c) => !['resolved', 'closed'].includes(c.status));
  const urgent = openComplaints.filter((c) => c.priority === 'urgent' || c.priority === 'high');
  const unassigned = openComplaints.filter((c) => !c.assigned_to);
  const pendingAllocation = (residents.data ?? []).filter((r) => !r.room_id && r.account_status === 'active');

  const capacity = (rooms.data ?? []).filter((r) => r.status !== 'inactive').reduce((a, r) => a + r.capacity, 0);
  const occupied = (rooms.data ?? []).reduce((a, r) => a + r.occupancy, 0);
  const occupancyPct = capacity ? Math.round((occupied / capacity) * 100) : 0;
  const todayDone = todays.filter((t) => t.status === 'verified' || t.status === 'awaiting_verification').length;

  const loading = tasks.isLoading || rooms.isLoading || complaints.isLoading;
  const emptyHostel = !loading && (rooms.data ?? []).length === 0;

  return (
    <>
      <PageHeader
        title={greeting(profile.full_name)}
        description={`${todayLong()} · ${hostel?.hostel_name ?? 'Your hostel'}`}
        actions={
          <>
            <Button icon={<Megaphone />} onClick={() => navigate('/notices?new=1')}>
              Post notice
            </Button>
            <Button variant="primary" icon={<CalendarPlus />} onClick={() => setScheduleOpen(true)} disabled={emptyHostel}>
              Schedule cleaning
            </Button>
          </>
        }
      />

      {emptyHostel && (
        <Card className="mb-5">
          <EmptyState
            icon={<BedDouble />}
            title="Set up your hostel"
            description="Add blocks and rooms, invite your housekeeping staff, then allocate residents. Dashboards fill in from real activity."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => navigate('/rooms')}>Add rooms</Button>
                <Button onClick={() => navigate('/staff')}>Invite staff</Button>
              </div>
            }
          />
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Occupancy"
          value={rooms.isLoading ? '—' : `${occupancyPct}%`}
          hint={`${occupied} of ${capacity} beds`}
          icon={<BedDouble />}
          tone="brand"
          onClick={() => navigate('/rooms')}
        />
        <StatCard
          label="Awaiting verification"
          value={tasks.isLoading ? '—' : awaiting.length}
          hint={stale.length ? `${stale.length} waiting over 4 h` : 'Residents to confirm'}
          icon={<ClipboardCheck />}
          tone="warning"
          onClick={() => navigate('/cleaning?tab=awaiting')}
        />
        <StatCard
          label="Open disputes"
          value={tasks.isLoading ? '—' : disputed.length}
          hint="Need your decision"
          icon={<Flag />}
          tone={disputed.length ? 'danger' : 'neutral'}
          onClick={() => navigate('/cleaning?tab=disputed')}
        />
        <StatCard
          label="Open complaints"
          value={complaints.isLoading ? '—' : openComplaints.length}
          hint={urgent.length ? `${urgent.length} high / urgent` : `${unassigned.length} unassigned`}
          icon={<Wrench />}
          tone={urgent.length ? 'danger' : 'neutral'}
          onClick={() => navigate('/complaints')}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader
              title="Needs attention"
              description="Disputes, stale verifications and urgent maintenance"
              icon={<AlertTriangle />}
            />
            {loading ? (
              <ListSkeleton rows={3} />
            ) : disputed.length + stale.length + urgent.length + pendingAllocation.length === 0 ? (
              <EmptyState compact title="Nothing needs your attention" description="Disputes and urgent issues will be listed here." />
            ) : (
              <ul className="divide-y divide-line">
                {disputed.map((t) => (
                  <AttentionItem
                    key={t.id}
                    tone="danger"
                    icon={<Flag />}
                    title={`Room ${t.room?.room_number} disputed · ${t.dispute_reason ?? 'Quality issue'}`}
                    meta={`${t.task_code} · ${nameOf(t.assigned_staff_id, 'Unassigned')}`}
                    action="Resolve"
                    onClick={() => setOpenTask(t.id)}
                  />
                ))}
                {urgent.slice(0, 4).map((c) => (
                  <AttentionItem
                    key={c.id}
                    tone="warning"
                    icon={<Siren />}
                    title={c.title}
                    meta={
                      <>
                        {c.ticket_number}
                        {c.room?.room_number ? ` · Room ${c.room.room_number}` : ''} · {c.assigned_to ? `Assigned to ${nameOf(c.assigned_to)}` : 'Unassigned'}
                      </>
                    }
                    badge={<PriorityBadge priority={c.priority} />}
                    action="Open"
                    onClick={() => navigate(`/complaints?id=${c.id}`)}
                  />
                ))}
                {stale.map((t) => (
                  <AttentionItem
                    key={t.id}
                    tone="neutral"
                    icon={<ClipboardCheck />}
                    title={`Room ${t.room?.room_number} unverified for ${timeAgo(t.completed_at).replace(' ago', '')}`}
                    meta={`${t.task_code} · remind residents or sign off`}
                    action="Review"
                    onClick={() => setOpenTask(t.id)}
                  />
                ))}
                {pendingAllocation.length > 0 && (
                  <AttentionItem
                    tone="neutral"
                    icon={<UserPlus />}
                    title={`${pendingAllocation.length} resident${pendingAllocation.length > 1 ? 's' : ''} waiting for a room`}
                    meta={pendingAllocation.slice(0, 3).map((r) => `${r.full_name}${r.requested_room ? ` (${r.requested_room})` : ''}`).join(', ')}
                    action="Allocate"
                    onClick={() => navigate('/residents?filter=unallocated')}
                  />
                )}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Today’s cleaning"
              description={todays.length ? `${todayDone} of ${todays.length} completed` : undefined}
              icon={<ClipboardCheck />}
              action={<ViewAll to="/cleaning?tab=open" />}
            />
            {todays.length > 0 && (
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <Progress value={(todayDone / todays.length) * 100} tone="success" />
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-3">
                  {(['scheduled', 'in_progress', 'awaiting_verification', 'verified', 'disputed', 'reclean_scheduled'] as const).map((s) => {
                    const n = todays.filter((t) => t.status === s).length;
                    return n ? (
                      <span key={s}>
                        {CLEANING_STATUS[s].label}: <span className="tabular font-medium text-ink-2">{n}</span>
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            )}
            {tasks.isLoading ? (
              <ListSkeleton rows={3} />
            ) : todays.length === 0 ? (
              <EmptyState
                compact
                title="No cleaning scheduled today"
                action={!emptyHostel && <Button size="sm" icon={<CalendarPlus />} onClick={() => setScheduleOpen(true)}>Schedule cleaning</Button>}
              />
            ) : (
              <div className="divide-y divide-line">
                {todays.slice(0, 6).map((t) => (
                  <TaskRow key={t.id} task={t} staffName={nameOf(t.assigned_staff_id, 'Unassigned')} onOpen={() => setOpenTask(t.id)} />
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Staff today" icon={<Users />} action={<ViewAll to="/staff" />} />
            {staffList.isLoading ? (
              <ListSkeleton rows={3} />
            ) : (staffList.data ?? []).length === 0 ? (
              <EmptyState compact title="No staff yet" action={<Button size="sm" onClick={() => navigate('/staff')}>Invite staff</Button>} />
            ) : (
              <ul className="divide-y divide-line">
                {(staffList.data ?? []).map((s) => {
                  const mine = todays.filter((t) => t.assigned_staff_id === s.id);
                  const done = mine.filter((t) => t.status === 'verified' || t.status === 'awaiting_verification').length;
                  return (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                      <Avatar name={s.full_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium">{s.full_name}</p>
                        <p className="truncate text-[12px] text-ink-3">
                          {s.staff ? SHIFT[s.staff.shift].split(' ·')[0] : '—'}
                          {s.staff?.employment_status !== 'active' && ' · not active'}
                        </p>
                      </div>
                      <span className={cn('tabular text-[12.5px]', mine.length ? 'text-ink-2' : 'text-ink-4')}>
                        {mine.length ? `${done}/${mine.length}` : 'No tasks'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent activity" icon={<History />} action={<ViewAll to="/audit" />} />
            {audit.isLoading ? (
              <ListSkeleton rows={4} />
            ) : (audit.data?.rows ?? []).length === 0 ? (
              <EmptyState compact title="No activity yet" />
            ) : (
              <CardBody className="py-2">
                <ul className="space-y-3 py-1">
                  {(audit.data?.rows ?? []).map((a) => (
                    <li key={a.id} className="text-[13px]">
                      <p className="text-ink-2">
                        <span className="font-medium text-ink">{nameOf(a.actor_id, 'System')}</span> {describeAudit(a)}
                      </p>
                      <p className="text-[11.5px] text-ink-4">{timeAgo(a.created_at)}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            )}
          </Card>
        </div>
      </div>

      <TaskDetailSheet taskId={openTask} onClose={() => setOpenTask(null)} />
      <ScheduleTaskDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} />
    </>
  );
}

function AttentionItem({
  icon,
  title,
  meta,
  action,
  onClick,
  tone,
  badge,
}: {
  icon: React.ReactNode;
  title: string;
  meta: React.ReactNode;
  action: string;
  onClick: () => void;
  tone: 'danger' | 'warning' | 'neutral';
  badge?: React.ReactNode;
}) {
  const iconCls = { danger: 'bg-danger-50 text-danger-600', warning: 'bg-warning-50 text-warning-600', neutral: 'bg-subtle text-ink-3' }[tone];
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4', iconCls)}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium">{title}</p>
        <p className="truncate text-[12.5px] text-ink-3">{meta}</p>
      </div>
      {badge && <span className="hidden sm:block">{badge}</span>}
      <Button size="sm" onClick={onClick}>
        {action}
      </Button>
    </li>
  );
}

