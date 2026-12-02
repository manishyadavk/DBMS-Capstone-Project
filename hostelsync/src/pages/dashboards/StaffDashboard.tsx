import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, CheckCircle2, ClipboardList, Clock, Flag, MapPin, RotateCcw, Wrench } from 'lucide-react';
import { useCurrentUser } from '../../context/AuthContext';
import { useBlocks, useComplaints, useMyStaffProfile, useTasks } from '../../hooks/queries';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorState, InlineAlert, ListSkeleton, Skeleton } from '../../components/ui/States';
import { PageHeader, StatCard } from '../../components/ui/Misc';
import { CleaningStatusBadge, TaskRow } from '../../components/cleaning/shared';
import { TaskWorkspace } from '../../components/cleaning/TaskWorkspace';
import { TaskDetailSheet } from '../../components/cleaning/TaskDetailSheet';
import { ComplaintDialog } from '../../components/complaints/ComplaintDialog';
import { ComplaintRow } from '../../components/complaints/shared';
import { ViewAll, greeting, todayLong } from './common';
import { EMPLOYMENT, SHIFT } from '../../lib/constants';
import type { CleaningTask } from '../../lib/types';
import { formatSchedule, todayISO } from '../../lib/format';

const OPEN = ['scheduled', 'reclean_scheduled', 'in_progress'] as const;

export function StaffDashboard() {
  const { profile } = useCurrentUser();
  const navigate = useNavigate();
  const staffProfile = useMyStaffProfile();
  const blocks = useBlocks();
  const tasks = useTasks({});
  const complaints = useComplaints();
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const today = todayISO();
  const all = useMemo(() => tasks.data ?? [], [tasks.data]);
  const queue = useMemo(
    () =>
      all
        .filter((t) => (OPEN as readonly string[]).includes(t.status) && t.scheduled_date <= today)
        .sort((a, b) => priority(a) - priority(b) || (a.scheduled_date + (a.scheduled_time ?? '')).localeCompare(b.scheduled_date + (b.scheduled_time ?? ''))),
    [all, today],
  );
  const upcoming = all
    .filter((t) => (OPEN as readonly string[]).includes(t.status) && t.scheduled_date > today)
    .sort((a, b) => (a.scheduled_date + (a.scheduled_time ?? '')).localeCompare(b.scheduled_date + (b.scheduled_time ?? '')));
  const todays = all.filter((t) => t.scheduled_date === today && t.status !== 'cancelled');
  const completedToday = todays.filter((t) => t.status === 'awaiting_verification' || t.status === 'verified').length;
  const recleans = all.filter((t) => t.status === 'reclean_scheduled' || (t.status === 'in_progress' && t.reclean_count > 0)).length;
  const disputed = all.filter((t) => t.status === 'disputed').length;

  const current: CleaningTask | undefined =
    queue.find((t) => t.id === selected) ?? queue.find((t) => t.status === 'in_progress') ?? queue[0];

  const sp = staffProfile.data;
  const block = blocks.data?.find((b) => b.id === sp?.assigned_block_id);
  const jobs = (complaints.data ?? []).filter((c) => c.assigned_to === profile.id && !['resolved', 'closed'].includes(c.status));

  return (
    <>
      <PageHeader
        title={greeting(profile.full_name)}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{todayLong()}</span>
            {sp && (
              <>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" />
                  {SHIFT[sp.shift]}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {block ? block.block_name : 'All blocks'}
                </span>
                {sp.employment_status !== 'active' && <Badge tone={EMPLOYMENT[sp.employment_status].tone}>{EMPLOYMENT[sp.employment_status].label}</Badge>}
              </>
            )}
          </span>
        }
        actions={
          <Button icon={<Wrench />} onClick={() => setReportOpen(true)}>
            Report issue
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Today’s tasks" value={tasks.isLoading ? '—' : todays.length} icon={<CalendarDays />} tone="brand" />
        <StatCard label="Completed today" value={tasks.isLoading ? '—' : completedToday} hint="Submitted or verified" icon={<CheckCircle2 />} tone="success" />
        <StatCard label="Pending" value={tasks.isLoading ? '—' : queue.length} hint="Including overdue" icon={<ClipboardList />} tone="warning" />
        <StatCard label="Re-cleans" value={tasks.isLoading ? '—' : recleans} hint={disputed ? `${disputed} awaiting warden` : 'From disputes'} icon={<RotateCcw />} tone={recleans ? 'danger' : 'neutral'} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          {tasks.isLoading ? (
            <CardBody>
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="mt-4 h-48 w-full" />
            </CardBody>
          ) : tasks.isError ? (
            <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
          ) : !current ? (
            <EmptyState
              icon={<CheckCircle2 />}
              title="You’re all done for now"
              description={upcoming.length ? `Next task: room ${upcoming[0].room?.room_number}, ${formatSchedule(upcoming[0].scheduled_date, upcoming[0].scheduled_time)}.` : 'New assignments appear here and in your notifications.'}
            />
          ) : (
            <>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    Room {current.room?.room_number}
                    <CleaningStatusBadge status={current.status} />
                  </span>
                }
                description={`${current.service_type} · ${formatSchedule(current.scheduled_date, current.scheduled_time)} · ${current.task_code}`}
                action={
                  <Button size="sm" variant="ghost" onClick={() => setOpenTask(current.id)}>
                    Details
                  </Button>
                }
              />
              <CardBody>
                {current.scheduled_date < today && (
                  <InlineAlert tone="warning" className="mb-4">
                    This task was scheduled for {formatSchedule(current.scheduled_date, current.scheduled_time)} and is overdue.
                  </InlineAlert>
                )}
                {current.reclean_count > 0 && current.dispute_reason && (
                  <InlineAlert tone="danger" icon={<Flag />} className="mb-4" title={`Re-clean: ${current.dispute_reason}`}>
                    {current.dispute_details}
                  </InlineAlert>
                )}
                <TaskWorkspace task={current} onSubmitted={() => setSelected(null)} />
              </CardBody>
            </>
          )}
        </Card>

        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Queue" description={queue.length ? `${queue.length} open` : undefined} icon={<ClipboardList />} action={<ViewAll to="/cleaning">History</ViewAll>} />
            {tasks.isLoading ? (
              <ListSkeleton rows={3} />
            ) : queue.length === 0 ? (
              <EmptyState compact title="Queue is empty" />
            ) : (
              <div className="divide-y divide-line">
                {queue.map((t) => (
                  <div key={t.id} className={current?.id === t.id ? 'bg-brand-50/50' : undefined}>
                    <TaskRow task={t} showStaff={false} onOpen={() => setSelected(t.id)} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          {upcoming.length > 0 && (
            <Card>
              <CardHeader title="Upcoming" icon={<CalendarDays />} />
              <div className="divide-y divide-line">
                {upcoming.slice(0, 5).map((t) => (
                  <TaskRow key={t.id} task={t} showStaff={false} onOpen={() => setOpenTask(t.id)} />
                ))}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Maintenance jobs" icon={<Wrench />} action={<ViewAll to="/complaints" />} />
            {complaints.isLoading ? (
              <ListSkeleton rows={2} />
            ) : jobs.length === 0 ? (
              <EmptyState compact title="No maintenance jobs assigned" />
            ) : (
              <div className="divide-y divide-line">
                {jobs.slice(0, 4).map((c) => (
                  <ComplaintRow key={c.id} complaint={c} onOpen={() => navigate(`/complaints?id=${c.id}`)} />
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <TaskDetailSheet taskId={openTask} onClose={() => setOpenTask(null)} />
      <ComplaintDialog open={reportOpen} onClose={() => setReportOpen(false)} />
    </>
  );
}

/** In-progress first, then re-cleans, then the rest. */
function priority(t: CleaningTask) {
  return t.status === 'in_progress' ? 0 : t.status === 'reclean_scheduled' ? 1 : 2;
}
