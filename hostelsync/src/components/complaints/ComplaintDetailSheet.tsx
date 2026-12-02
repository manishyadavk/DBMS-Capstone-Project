import { useEffect, useState } from 'react';
import { Check, ImagePlus, Play, Send } from 'lucide-react';
import { Sheet } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { DetailRow } from '../ui/Card';
import { Field, Select, Textarea } from '../ui/Field';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../ui/States';
import { Avatar, ConfirmDialog } from '../ui/Misc';
import { PhotoGallery } from '../PhotoGallery';
import { PhotoPicker } from '../PhotoPicker';
import { ComplaintStatusBadge, PriorityBadge } from './shared';
import { useComplaint, useComplaintAttachments, useComplaintUpdates, useDirectory, useStaffList } from '../../hooks/queries';
import { useAction } from '../../hooks/useAction';
import { useCurrentUser } from '../../context/AuthContext';
import { complaintService } from '../../services/complaintService';
import { COMPLAINT_CATEGORY, COMPLAINT_FLOW, COMPLAINT_PRIORITY, COMPLAINT_STATUS } from '../../lib/constants';
import type { Complaint, ComplaintPriority, ComplaintStatus } from '../../lib/types';
import { cn, formatDateTime, hoursLabel } from '../../lib/format';

export function ComplaintDetailSheet({ complaintId, onClose }: { complaintId: string | null; onClose: () => void }) {
  const complaint = useComplaint(complaintId);
  const c = complaint.data;
  return (
    <Sheet
      open={!!complaintId}
      onClose={onClose}
      title={c ? c.title : 'Complaint'}
      subtitle={
        c && (
          <>
            <ComplaintStatusBadge status={c.status} />
            <PriorityBadge priority={c.priority} />
            <span className="font-mono text-[12px]">{c.ticket_number}</span>
          </>
        )
      }
    >
      {complaint.isLoading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : complaint.isError ? (
        <ErrorState error={complaint.error} onRetry={() => complaint.refetch()} />
      ) : !c ? (
        <EmptyState title="Complaint not found" description="It may not exist or you don’t have access to it." />
      ) : (
        <ComplaintBody complaint={c} />
      )}
    </Sheet>
  );
}

function Stepper({ status }: { status: ComplaintStatus }) {
  if (status === 'closed') return <InlineAlert tone="neutral">Closed without further action.</InlineAlert>;
  const idx = COMPLAINT_FLOW.indexOf(status);
  return (
    <ol className="flex items-start">
      {COMPLAINT_FLOW.map((s, i) => {
        const done = i <= idx;
        return (
          <li key={s} className="flex flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={cn('h-0.5 flex-1', i === 0 ? 'bg-transparent' : i <= idx ? 'bg-brand-500' : 'bg-line')} />
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
                  done ? 'border-brand-500 bg-brand-500 text-white' : 'border-line-strong bg-surface text-ink-4',
                  i === idx && 'ring-4 ring-brand-100',
                )}
              >
                {i < idx || status === 'resolved' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('h-0.5 flex-1', i === COMPLAINT_FLOW.length - 1 ? 'bg-transparent' : i < idx ? 'bg-brand-500' : 'bg-line')} />
            </div>
            <span className={cn('mt-1.5 text-[11px] leading-tight', done ? 'font-medium text-ink-2' : 'text-ink-4')}>
              {COMPLAINT_STATUS[s].label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ComplaintBody({ complaint: c }: { complaint: Complaint }) {
  const { profile, role } = useCurrentUser();
  const { nameOf } = useDirectory();
  const updates = useComplaintUpdates(c.id);
  const attachments = useComplaintAttachments(c.id);
  const [comment, setComment] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const isClosed = c.status === 'resolved' || c.status === 'closed';
  const canAddPhoto = !isClosed && (c.resident_id === profile.id || role === 'warden' || c.assigned_to === profile.id);
  const keys = [['complaints'], ['complaint', c.id], ['report']];

  const post = useAction(() => complaintService.comment(c.id, comment.trim()), {
    success: 'Comment added',
    invalidate: [['complaint', c.id, 'updates']],
    onSuccess: () => setComment(''),
  });
  const upload = useAction(
    async () => {
      for (const f of files) await complaintService.addPhoto(c.id, f);
    },
    { success: 'Photos added', invalidate: [['complaint', c.id, 'attachments']], onSuccess: () => setFiles([]) },
  );

  return (
    <div className="space-y-6 px-5 py-5">
      <Stepper status={c.status} />

      {role === 'warden' && <WardenControls complaint={c} keys={keys} />}
      {role === 'staff' && c.assigned_to === profile.id && <StaffControls complaint={c} keys={keys} />}

      {c.resolution_note && (
        <InlineAlert tone={c.status === 'resolved' ? 'success' : 'neutral'} title={c.status === 'resolved' ? 'Resolution' : 'Closing note'}>
          {c.resolution_note}
        </InlineAlert>
      )}

      <section>
        <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Description</h3>
        <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-2">{c.description}</p>
      </section>

      <section>
        <dl className="divide-y divide-line rounded-lg border border-line px-3">
          <DetailRow label="Category">{COMPLAINT_CATEGORY[c.category]}</DetailRow>
          <DetailRow label="Room">{c.room?.room_number ?? 'Not room-specific'}</DetailRow>
          {role !== 'resident' && <DetailRow label="Reported by">{nameOf(c.resident_id, 'Resident')}</DetailRow>}
          <DetailRow label="Assigned to">{nameOf(c.assigned_to, 'Not assigned yet')}</DetailRow>
          <DetailRow label="Submitted">{formatDateTime(c.created_at)}</DetailRow>
          {c.resolved_at && (
            <DetailRow label="Resolved">
              {formatDateTime(c.resolved_at)}{' '}
              <span className="font-normal text-ink-3">
                · {hoursLabel((new Date(c.resolved_at).getTime() - new Date(c.created_at).getTime()) / 3600_000)}
              </span>
            </DetailRow>
          )}
        </dl>
      </section>

      <section>
        <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Photos</h3>
        {attachments.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <PhotoGallery
            bucket="complaint-photos"
            emptyText={canAddPhoto ? undefined : 'No photos attached.'}
            photos={(attachments.data ?? []).map((a) => ({
              id: a.id,
              path: a.photo_path,
              meta: `${nameOf(a.uploaded_by, '')} · ${formatDateTime(a.uploaded_at)}`,
            }))}
          />
        )}
        {canAddPhoto && (
          <div className="mt-3">
            <PhotoPicker files={files} onChange={setFiles} max={3} label="Add" />
            {files.length > 0 && (
              <Button size="sm" className="mt-2" icon={<ImagePlus />} loading={upload.isPending} onClick={() => upload.mutate(undefined)}>
                Upload {files.length} photo{files.length > 1 ? 's' : ''}
              </Button>
            )}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Updates</h3>
        {updates.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <ol className="space-y-4">
            {(updates.data ?? []).map((u) => (
              <li key={u.id} className="flex gap-3">
                <Avatar name={nameOf(u.updated_by, '?')} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px]">
                    <span className="font-medium">{u.updated_by === profile.id ? 'You' : nameOf(u.updated_by, 'Hostel office')}</span>
                    {u.status === 'submitted' ? (
                      <span className="text-ink-3"> submitted this complaint</span>
                    ) : u.status && (
                      <span className="text-ink-3">
                        {' '}
                        set status to <span className="font-medium text-ink-2">{COMPLAINT_STATUS[u.status].label}</span>
                      </span>
                    )}
                    <span className="text-[11.5px] text-ink-4"> · {formatDateTime(u.created_at)}</span>
                  </p>
                  {u.message && u.message !== 'Complaint submitted' && (
                    <p className="mt-1 rounded-lg bg-subtle px-3 py-2 text-[13px] text-ink-2">{u.message}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-4 flex gap-2">
          <Textarea
            rows={2}
            value={comment}
            maxLength={1000}
            placeholder="Add a comment…"
            aria-label="Add a comment"
            onChange={(e) => setComment(e.target.value)}
          />
          <Button
            className="self-end"
            icon={<Send />}
            aria-label="Post comment"
            disabled={comment.trim().length < 2}
            loading={post.isPending}
            onClick={() => post.mutate(undefined)}
          />
        </div>
      </section>
    </div>
  );
}

function WardenControls({ complaint: c, keys }: { complaint: Complaint; keys: string[][] }) {
  const staff = useStaffList();
  const [status, setStatus] = useState<ComplaintStatus>(c.status);
  const [assignee, setAssignee] = useState(c.assigned_to ?? '');
  const [priority, setPriority] = useState<ComplaintPriority>(c.priority);
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setStatus(c.status);
    setAssignee(c.assigned_to ?? '');
    setPriority(c.priority);
  }, [c.status, c.assigned_to, c.priority]);

  const changed = status !== c.status || (assignee || null) !== c.assigned_to || priority !== c.priority || message.trim().length > 0;
  const needsNote = (status === 'resolved' || status === 'closed') && status !== c.status && message.trim().length < 3;
  const needsAssignee = (status === 'assigned' || status === 'in_progress') && !assignee;

  const save = useAction(
    () =>
      complaintService.update(c.id, {
        status: status !== c.status ? status : undefined,
        assignedTo: assignee && assignee !== c.assigned_to ? assignee : undefined,
        priority: priority !== c.priority ? priority : undefined,
        message,
      }),
    { success: 'Complaint updated', invalidate: keys, onSuccess: () => { setMessage(''); setTouched(false); } },
  );

  return (
    <div className="rounded-xl border border-line bg-subtle/50 p-4">
      <p className="mb-3 text-[13px] font-semibold">Manage ticket</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status">
          {(id) => (
            <Select id={id} value={status} onChange={(e) => setStatus(e.target.value as ComplaintStatus)}>
              {(Object.keys(COMPLAINT_STATUS) as ComplaintStatus[]).map((s) => (
                <option key={s} value={s}>
                  {COMPLAINT_STATUS[s].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Assignee" error={touched && needsAssignee ? 'Required for this status' : null}>
          {(id) => (
            <Select id={id} value={assignee} onChange={(e) => setAssignee(e.target.value)} invalid={touched && needsAssignee}>
              <option value="">Unassigned</option>
              {(staff.data ?? [])
                .filter((s) => s.account_status === 'active' || s.id === c.assigned_to)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(id) => (
            <Select id={id} value={priority} onChange={(e) => setPriority(e.target.value as ComplaintPriority)}>
              {(Object.keys(COMPLAINT_PRIORITY) as ComplaintPriority[]).map((p) => (
                <option key={p} value={p}>
                  {COMPLAINT_PRIORITY[p].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field
        className="mt-3"
        label={status === 'resolved' || status === 'closed' ? 'Resolution note' : 'Message to resident (optional)'}
        required={needsNote}
        error={touched && needsNote ? 'Add a short resolution note.' : null}
      >
        {(id, d) => (
          <Textarea id={id} aria-describedby={d} rows={2} maxLength={1000} value={message} invalid={touched && needsNote} onChange={(e) => setMessage(e.target.value)} />
        )}
      </Field>
      <div className="mt-3 flex justify-end">
        <Button
          variant="primary"
          size="sm"
          disabled={!changed}
          loading={save.isPending}
          onClick={() => {
            setTouched(true);
            if (!needsNote && !needsAssignee) save.mutate(undefined);
          }}
        >
          Save update
        </Button>
      </div>
    </div>
  );
}

function StaffControls({ complaint: c, keys }: { complaint: Complaint; keys: string[][] }) {
  const [resolveOpen, setResolveOpen] = useState(false);
  const start = useAction(() => complaintService.update(c.id, { status: 'in_progress' }), { success: 'Marked in progress', invalidate: keys });
  const resolve = useAction((note: string) => complaintService.update(c.id, { status: 'resolved', message: note }), {
    success: 'Complaint resolved — resident notified',
    invalidate: keys,
    onSuccess: () => setResolveOpen(false),
  });
  if (c.status !== 'assigned' && c.status !== 'in_progress') return null;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-subtle/50 p-4 sm:flex-row sm:items-center">
      <p className="flex-1 text-[13px] text-ink-2">
        {c.status === 'assigned' ? 'This job is assigned to you. Start it when you begin work.' : 'Mark resolved once the issue is fixed.'}
      </p>
      {c.status === 'assigned' ? (
        <Button variant="primary" size="sm" icon={<Play />} loading={start.isPending} onClick={() => start.mutate(undefined)}>
          Start work
        </Button>
      ) : (
        <Button variant="primary" size="sm" icon={<Check />} onClick={() => setResolveOpen(true)}>
          Mark resolved
        </Button>
      )}
      <ConfirmDialog
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Resolve complaint"
        description="The resident and warden will be notified."
        noteLabel="What was done?"
        noteRequired
        confirmLabel="Mark resolved"
        loading={resolve.isPending}
        onConfirm={(note) => resolve.mutate(note)}
      />
    </div>
  );
}
