import { useState } from 'react';
import { BellRing, CalendarCog, CheckCircle2, Circle, Flag, Gavel, ShieldCheck, XCircle } from 'lucide-react';
import { Sheet } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { DetailRow } from '../ui/Card';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../ui/States';
import { ConfirmDialog } from '../ui/Misc';
import { PhotoGallery } from '../PhotoGallery';
import { CleaningStatusBadge } from './shared';
import { TaskWorkspace } from './TaskWorkspace';
import { DisputeDialog, EditTaskDialog, ResolveDisputeDialog, VerifyDialog } from './CleaningDialogs';
import { useDirectory, useTask, useTaskEvents, useTaskEvidence } from '../../hooks/queries';
import { useAction } from '../../hooks/useAction';
import { useCurrentUser } from '../../context/AuthContext';
import { cleaningService } from '../../services/cleaningService';
import { CLEANING_STATUS } from '../../lib/constants';
import type { CleaningTask } from '../../lib/types';
import { cn, formatDateTime, formatSchedule } from '../../lib/format';

const OVERRIDE_HOURS = 4;

export function TaskDetailSheet({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const task = useTask(taskId);
  const t = task.data;
  return (
    <Sheet
      open={!!taskId}
      onClose={onClose}
      title={t ? `${t.room?.room_number ?? 'Room'} · ${t.service_type}` : 'Cleaning task'}
      subtitle={
        t && (
          <>
            <CleaningStatusBadge status={t.status} />
            <span className="font-mono text-[12px]">{t.task_code}</span>
            <span>·</span>
            <span>{formatSchedule(t.scheduled_date, t.scheduled_time)}</span>
          </>
        )
      }
      footer={t ? <TaskActions task={t} onClose={onClose} /> : undefined}
    >
      {task.isLoading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : task.isError ? (
        <ErrorState error={task.error} onRetry={() => task.refetch()} />
      ) : !t ? (
        <EmptyState title="Task not found" description="It may have been removed or you no longer have access to it." />
      ) : (
        <TaskBody task={t} />
      )}
    </Sheet>
  );
}

function TaskBody({ task }: { task: CleaningTask }) {
  const { profile, role } = useCurrentUser();
  const { nameOf } = useDirectory();
  const evidence = useTaskEvidence(task.id);
  const events = useTaskEvents(task.id);
  const isAssignedStaff = role === 'staff' && task.assigned_staff_id === profile.id;
  const staffActive = isAssignedStaff && ['scheduled', 'reclean_scheduled', 'in_progress'].includes(task.status);

  const staffPhotos = (evidence.data ?? []).filter((e) => e.kind === 'staff_evidence');
  const disputePhotos = (evidence.data ?? []).filter((e) => e.kind === 'dispute_evidence');
  const doneCount = task.checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-6 px-5 py-5">
      {task.status === 'disputed' && (
        <InlineAlert tone="danger" icon={<Flag />} title={`Disputed: ${task.dispute_reason ?? 'Quality issue'}`}>
          {task.dispute_details}
        </InlineAlert>
      )}
      {task.status === 'awaiting_verification' && role === 'resident' && (
        <InlineAlert tone="warning" title="Please review this cleaning">
          Check the photos and your room, then verify or raise a dispute.
        </InlineAlert>
      )}

      {staffActive && (
        <section>
          <TaskWorkspace task={task} />
        </section>
      )}

      <section>
        <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Details</h3>
        <dl className="divide-y divide-line rounded-lg border border-line px-3">
          <DetailRow label="Room">
            {task.room?.room_number ?? '—'}
            {task.room && (
              <span className="font-normal text-ink-3">
                {' '}
                · Block {task.room.block?.block_code ?? '—'}, floor {task.room.floor}
              </span>
            )}
          </DetailRow>
          <DetailRow label="Service">{task.service_type}</DetailRow>
          <DetailRow label="Scheduled">{formatSchedule(task.scheduled_date, task.scheduled_time)}</DetailRow>
          <DetailRow label="Assigned staff">{nameOf(task.assigned_staff_id, 'Unassigned')}</DetailRow>
          {task.started_at && <DetailRow label="Started">{formatDateTime(task.started_at)}</DetailRow>}
          {task.completed_at && <DetailRow label="Submitted">{formatDateTime(task.completed_at)}</DetailRow>}
          {task.verified_at && (
            <DetailRow label="Verified">
              {formatDateTime(task.verified_at)}
              <span className="font-normal text-ink-3">
                {' '}
                · {task.verification_method === 'warden_override' ? 'warden sign-off' : `by ${nameOf(task.verified_by, 'resident')}`}
              </span>
            </DetailRow>
          )}
          {task.reclean_count > 0 && <DetailRow label="Re-cleans">{task.reclean_count}</DetailRow>}
        </dl>
      </section>

      {!staffActive && task.checklist.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Checklist</h3>
            <span className="tabular text-[12.5px] text-ink-3">
              {doneCount}/{task.checklist.length} completed
            </span>
          </div>
          <ul className="space-y-1">
            {task.checklist.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5 text-[13.5px]">
                {c.done ? <CheckCircle2 className="size-4 text-success-600" /> : <Circle className="size-4 text-ink-4" />}
                <span className={cn(c.done ? 'text-ink-2' : 'text-ink-3')}>{c.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!staffActive && (
        <section>
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Staff evidence</h3>
          {evidence.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <PhotoGallery
              bucket="cleaning-evidence"
              emptyText="No photos uploaded yet."
              photos={staffPhotos.map((e) => ({
                id: e.id,
                path: e.photo_path,
                caption: e.caption,
                meta: `${nameOf(e.uploaded_by, 'Staff')} · ${formatDateTime(e.uploaded_at)}`,
              }))}
            />
          )}
        </section>
      )}

      {disputePhotos.length > 0 && (
        <section>
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Resident photos</h3>
          <PhotoGallery
            bucket="cleaning-evidence"
            photos={disputePhotos.map((e) => ({
              id: e.id,
              path: e.photo_path,
              caption: e.caption,
              meta: formatDateTime(e.uploaded_at),
              tag: <Badge tone="danger">Dispute</Badge>,
            }))}
          />
        </section>
      )}

      {(task.staff_notes || task.resident_notes || task.warden_notes) && (
        <section className="space-y-2">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Notes</h3>
          {task.staff_notes && !staffActive && <Note who="Staff" text={task.staff_notes} />}
          {task.resident_notes && <Note who="Resident" text={task.resident_notes} />}
          {task.warden_notes && <Note who="Warden" text={task.warden_notes} />}
        </section>
      )}

      <section>
        <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-ink-3">History</h3>
        {events.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <ol className="relative space-y-4 border-l border-line pl-5">
            {(events.data ?? []).map((e) => (
              <li key={e.id} className="relative">
                <span className={cn('absolute -left-[25px] top-1 size-2.5 rounded-full ring-4 ring-surface', dotColor(e.to_status))} />
                <p className="text-[13px] font-medium">
                  {e.from_status ? CLEANING_STATUS[e.to_status].label : 'Task created'}
                  <span className="font-normal text-ink-3"> · {nameOf(e.actor_id, 'System')}</span>
                </p>
                {e.note && e.note !== 'Task created' && <p className="text-[12.5px] text-ink-3">{e.note}</p>}
                <p className="text-[11.5px] text-ink-4">{formatDateTime(e.created_at)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function dotColor(s: CleaningTask['status']) {
  return {
    scheduled: 'bg-ink-4',
    in_progress: 'bg-info-600',
    awaiting_verification: 'bg-warning-600',
    verified: 'bg-success-600',
    disputed: 'bg-danger-600',
    reclean_scheduled: 'bg-brand-500',
    cancelled: 'bg-ink-4',
  }[s];
}

function Note({ who, text }: { who: string; text: string }) {
  return (
    <div className="rounded-lg bg-subtle px-3 py-2 text-[13px]">
      <span className="font-medium text-ink-2">{who}: </span>
      <span className="text-ink-2">{text}</span>
    </div>
  );
}

function TaskActions({ task, onClose }: { task: CleaningTask; onClose: () => void }) {
  const { profile, role } = useCurrentUser();
  const [dialog, setDialog] = useState<null | 'verify' | 'dispute' | 'edit' | 'resolve' | 'override' | 'cancel'>(null);
  const keys = [['tasks'], ['task', task.id], ['report']];

  const remind = useAction(() => cleaningService.remind(task.id), { success: 'Reminder sent to the room’s residents' });
  const override = useAction((note: string) => cleaningService.overrideVerification(task.id, note), {
    success: 'Task signed off',
    invalidate: keys,
    onSuccess: () => setDialog(null),
  });
  const cancel = useAction((note: string) => cleaningService.cancel(task.id, note), {
    success: 'Task cancelled',
    invalidate: keys,
    onSuccess: () => {
      setDialog(null);
      onClose();
    },
  });

  const isRoomResident = role === 'resident' && profile.room_id === task.room_id;
  const isWarden = role === 'warden';
  const open = ['scheduled', 'reclean_scheduled', 'in_progress'].includes(task.status);
  const overrideAt = task.completed_at ? new Date(new Date(task.completed_at).getTime() + OVERRIDE_HOURS * 3600_000) : null;
  const canOverride = overrideAt ? overrideAt.getTime() <= Date.now() : false;

  const buttons: React.ReactNode[] = [];
  if (isRoomResident && task.status === 'awaiting_verification') {
    buttons.push(
      <Button key="d" variant="danger-ghost" icon={<Flag />} onClick={() => setDialog('dispute')}>
        Raise dispute
      </Button>,
      <Button key="v" variant="primary" icon={<CheckCircle2 />} onClick={() => setDialog('verify')}>
        Verify cleaning
      </Button>,
    );
  }
  if (isWarden && open) {
    buttons.push(
      <Button key="c" variant="danger-ghost" icon={<XCircle />} onClick={() => setDialog('cancel')}>
        Cancel task
      </Button>,
      <Button key="e" icon={<CalendarCog />} onClick={() => setDialog('edit')}>
        Reassign / reschedule
      </Button>,
    );
  }
  if (isWarden && task.status === 'awaiting_verification') {
    buttons.push(
      <Button key="r" icon={<BellRing />} loading={remind.isPending} onClick={() => remind.mutate(undefined)}>
        Remind residents
      </Button>,
      <Button
        key="o"
        icon={<ShieldCheck />}
        disabled={!canOverride}
        title={canOverride ? undefined : `Available after ${overrideAt ? formatDateTime(overrideAt.toISOString()) : '4 hours'}`}
        onClick={() => setDialog('override')}
      >
        Warden sign-off
      </Button>,
    );
  }
  if (isWarden && task.status === 'disputed') {
    buttons.push(
      <Button key="res" variant="primary" icon={<Gavel />} onClick={() => setDialog('resolve')}>
        Resolve dispute
      </Button>,
    );
  }

  return (
    <>
      {isWarden && task.status === 'awaiting_verification' && !canOverride && overrideAt && (
        <p className="mr-auto text-[12px] text-ink-3">Sign-off unlocks {formatDateTime(overrideAt.toISOString())}</p>
      )}
      {buttons.length ? buttons : <Button onClick={onClose}>Close</Button>}
      <VerifyDialog task={task} open={dialog === 'verify'} onClose={() => setDialog(null)} />
      <DisputeDialog task={task} open={dialog === 'dispute'} onClose={() => setDialog(null)} />
      {isWarden && (
        <>
          <EditTaskDialog task={task} open={dialog === 'edit'} onClose={() => setDialog(null)} />
          <ResolveDisputeDialog task={task} open={dialog === 'resolve'} onClose={() => setDialog(null)} />
          <ConfirmDialog
            open={dialog === 'override'}
            onClose={() => setDialog(null)}
            title="Sign off without resident verification"
            description={`Residents haven’t responded for over ${OVERRIDE_HOURS} hours. Your sign-off is recorded in the task history and audit log.`}
            noteLabel="Reason / inspection note"
            noteRequired
            confirmLabel="Sign off task"
            loading={override.isPending}
            onConfirm={(note) => override.mutate(note)}
          />
          <ConfirmDialog
            open={dialog === 'cancel'}
            onClose={() => setDialog(null)}
            title={`Cancel ${task.task_code}?`}
            description="The assigned staff member will be notified. Cancelled tasks stay in the history."
            noteLabel="Reason (optional)"
            tone="danger"
            confirmLabel="Cancel task"
            loading={cancel.isPending}
            onConfirm={(note) => cancel.mutate(note)}
          />
        </>
      )}
    </>
  );
}
