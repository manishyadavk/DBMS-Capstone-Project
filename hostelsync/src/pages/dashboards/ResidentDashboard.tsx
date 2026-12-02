import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Armchair, BedDouble, Bell, CalendarClock, CheckCircle2, Flag, Plus, Sparkles, Wrench } from 'lucide-react';
import { useCurrentUser } from '../../context/AuthContext';
import { useComplaints, useDirectory, useNotifications, useRoom, useTasks } from '../../hooks/queries';
import { Card, CardBody, CardHeader, DetailRow } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState, InlineAlert, ListSkeleton, Skeleton } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/Misc';
import { CleaningStatusBadge } from '../../components/cleaning/shared';
import { TaskDetailSheet } from '../../components/cleaning/TaskDetailSheet';
import { ComplaintDialog } from '../../components/complaints/ComplaintDialog';
import { ComplaintRow } from '../../components/complaints/shared';
import { RoomAssetsDialog } from '../../components/rooms/RoomAssetsDialog';
import { NotificationIcon } from '../../components/NotificationIcon';
import { RecentNotices, ViewAll, greeting, todayLong } from './common';
import { ROOM_TYPE } from '../../lib/constants';
import { notificationHref } from '../../lib/notificationLinks';
import { formatSchedule, timeAgo, todayISO, toISODate } from '../../lib/format';

export function ResidentDashboard() {
  const { profile, hostel } = useCurrentUser();
  const navigate = useNavigate();
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const room = useRoom(profile.room_id);
  const tasks = useTasks({}, !!profile.room_id);
  const complaints = useComplaints();
  const notifications = useNotifications();
  const { nameOf } = useDirectory();

  const awaiting = (tasks.data ?? []).filter((t) => t.status === 'awaiting_verification');
  const next = useMemo(
    () =>
      (tasks.data ?? [])
        .filter((t) => ['scheduled', 'reclean_scheduled', 'in_progress'].includes(t.status) && t.scheduled_date >= todayISO())
        .sort((a, b) => (a.scheduled_date + (a.scheduled_time ?? '')).localeCompare(b.scheduled_date + (b.scheduled_time ?? '')))[0],
    [tasks.data],
  );
  const monthAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toISODate(d);
  }, []);
  const recent = (tasks.data ?? []).filter((t) => t.scheduled_date >= monthAgo);
  const verified = recent.filter((t) => t.status === 'verified').length;
  const disputed = recent.filter((t) => t.status === 'disputed' || t.reclean_count > 0).length;
  const openComplaints = (complaints.data ?? []).filter((c) => !['resolved', 'closed'].includes(c.status));

  return (
    <>
      <PageHeader
        title={greeting(profile.full_name)}
        description={`${todayLong()}${hostel ? ` · ${hostel.hostel_name}` : ''}`}
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setComplaintOpen(true)} disabled={!profile.hostel_id}>
            Raise complaint
          </Button>
        }
      />

      {!profile.hostel_id ? (
        <InlineAlert tone="warning" title="Your account isn’t linked to a hostel" className="mb-5">
          Ask your warden to register you, or sign up again and select your hostel.
        </InlineAlert>
      ) : !profile.room_id ? (
        <InlineAlert tone="info" title="Room allocation pending" className="mb-5" icon={<BedDouble />}>
          {profile.requested_room
            ? `You requested room ${profile.requested_room}. `
            : ''}
          Your warden will confirm your room shortly. Your cleaning schedule appears here once it’s allocated.
        </InlineAlert>
      ) : null}

      {awaiting.length > 0 && (
        <Card className="mb-5 border-warning-600/30 bg-warning-50/40">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warning-50 text-warning-600 ring-1 ring-warning-600/20">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold">
                {awaiting.length === 1 ? 'Your room was cleaned — please verify' : `${awaiting.length} cleanings need your verification`}
              </p>
              <p className="text-[13px] text-ink-3">
                {awaiting[0].service_type} by {nameOf(awaiting[0].assigned_staff_id, 'housekeeping')} ·{' '}
                {awaiting[0].completed_at ? `submitted ${timeAgo(awaiting[0].completed_at)}` : ''}. Wardens may sign off after 4 hours
                without a response.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="danger-ghost" icon={<Flag />} onClick={() => setOpenTask(awaiting[0].id)}>
                Dispute
              </Button>
              <Button variant="primary" icon={<CheckCircle2 />} onClick={() => setOpenTask(awaiting[0].id)}>
                Review & verify
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="grid gap-5 sm:grid-cols-2">
            <Card>
              <CardHeader title="Your room" icon={<BedDouble />} />
              <CardBody className="pt-2">
                {!profile.room_id ? (
                  <p className="py-4 text-[13px] text-ink-3">Not allocated yet.</p>
                ) : room.isLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : room.data ? (
                  <>
                    <p className="text-[26px] font-semibold tracking-tight">{room.data.room_number}</p>
                    <dl className="divide-y divide-line">
                      <DetailRow label="Block / floor">
                        {room.data.block?.block_name ?? '—'} · Floor {room.data.floor}
                      </DetailRow>
                      <DetailRow label="Type">{ROOM_TYPE[room.data.room_type]}</DetailRow>
                      <DetailRow label="Occupancy">
                        {room.data.occupancy} of {room.data.capacity}
                      </DetailRow>
                    </dl>
                    <Button size="sm" className="mt-3" icon={<Armchair />} onClick={() => setAssetsOpen(true)}>
                      Room assets
                    </Button>
                  </>
                ) : (
                  <p className="py-4 text-[13px] text-ink-3">Room details unavailable.</p>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Next cleaning" icon={<CalendarClock />} action={<ViewAll to="/cleaning?tab=upcoming" />} />
              <CardBody className="pt-3">
                {tasks.isLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : next ? (
                  <button type="button" className="w-full text-left" onClick={() => setOpenTask(next.id)}>
                    <p className="text-[18px] font-semibold tracking-tight">{formatSchedule(next.scheduled_date, next.scheduled_time)}</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">{next.service_type}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <CleaningStatusBadge status={next.status} />
                      <span className="text-[12.5px] text-ink-3">{nameOf(next.assigned_staff_id, 'Unassigned')}</span>
                    </div>
                  </button>
                ) : (
                  <p className="py-2 text-[13px] text-ink-3">No upcoming cleaning scheduled.</p>
                )}
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-center">
                  <div>
                    <p className="tabular text-[18px] font-semibold">{verified}</p>
                    <p className="text-[12px] text-ink-3">Verified (30 days)</p>
                  </div>
                  <div>
                    <p className="tabular text-[18px] font-semibold">{disputed}</p>
                    <p className="text-[12px] text-ink-3">Disputed / re-cleaned</p>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Your complaints"
              description={openComplaints.length ? `${openComplaints.length} open` : undefined}
              icon={<Wrench />}
              action={<ViewAll to="/complaints" />}
            />
            {complaints.isLoading ? (
              <ListSkeleton rows={2} />
            ) : (complaints.data ?? []).length === 0 ? (
              <EmptyState
                compact
                title="No complaints raised"
                description="Report plumbing, electrical or furniture issues and track them here."
                action={<Button size="sm" icon={<Plus />} onClick={() => setComplaintOpen(true)} disabled={!profile.hostel_id}>Raise complaint</Button>}
              />
            ) : (
              <div className="divide-y divide-line">
                {(complaints.data ?? []).slice(0, 4).map((c) => (
                  <ComplaintRow key={c.id} complaint={c} onOpen={() => navigate(`/complaints?id=${c.id}`)} />
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <RecentNotices />
          <Card>
            <CardHeader title="Recent activity" icon={<Bell />} action={<ViewAll to="/notifications" />} />
            {notifications.isLoading ? (
              <ListSkeleton rows={3} />
            ) : (notifications.data ?? []).length === 0 ? (
              <EmptyState compact title="No notifications yet" />
            ) : (
              <ul className="divide-y divide-line">
                {(notifications.data ?? []).slice(0, 4).map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => navigate(notificationHref(n, 'resident'))} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-subtle/60 sm:px-5">
                      <NotificationIcon type={n.type} />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">{n.title}</p>
                        <p className="text-[11.5px] text-ink-4">{timeAgo(n.created_at)}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <TaskDetailSheet taskId={openTask} onClose={() => setOpenTask(null)} />
      <ComplaintDialog open={complaintOpen} onClose={() => setComplaintOpen(false)} />
      <RoomAssetsDialog room={room.data ?? null} open={assetsOpen} onClose={() => setAssetsOpen(false)} />
    </>
  );
}
