import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardPlus, Flag, Gavel, Plus, Trash2 } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Checkbox, ChoiceGroup, Field, Input, Select, Textarea } from '../ui/Field';
import { InlineAlert } from '../ui/States';
import { SearchInput } from '../ui/Misc';
import { PhotoPicker } from '../PhotoPicker';
import { useAction } from '../../hooks/useAction';
import { useBlocks, useDirectory, useRooms, useStaffList } from '../../hooks/queries';
import { useCurrentUser } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { cleaningService } from '../../services/cleaningService';
import { DISPUTE_REASONS, SERVICE_TYPES, SHIFT } from '../../lib/constants';
import type { CleaningTask } from '../../lib/types';
import { cn, todayISO } from '../../lib/format';
import { errorMessage } from '../../lib/errors';

const taskKeys = [['tasks'], ['report']];

/** Active staff for assignment selects (warden view, includes shift). */
function useAssignableStaff() {
  const staff = useStaffList();
  return (staff.data ?? []).filter((s) => s.account_status === 'active' && s.staff?.employment_status === 'active');
}

// ---------------------------------------------------------------------------
// Warden: schedule cleaning for one or more rooms
// ---------------------------------------------------------------------------
export function ScheduleTaskDialog({ open, onClose, presetRoomId }: { open: boolean; onClose: () => void; presetRoomId?: string }) {
  const { hostelId } = useCurrentUser();
  const rooms = useRooms(open);
  const blocks = useBlocks();
  const staff = useAssignableStaff();
  const toast = useToast();
  const qc = useQueryClient();

  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [blockFilter, setBlockFilter] = useState('');
  const [search, setSearch] = useState('');
  const [service, setService] = useState(SERVICE_TYPES[0]);
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('10:00');
  const [staffId, setStaffId] = useState('');
  const [customChecklist, setCustomChecklist] = useState(false);
  const [items, setItems] = useState<string[]>(['']);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRoomIds(presetRoomId ? [presetRoomId] : []);
      setErrors({});
      setSearch('');
    }
  }, [open, presetRoomId]);

  const selectable = useMemo(
    () =>
      (rooms.data ?? [])
        .filter((r) => r.status !== 'inactive')
        .filter((r) => !blockFilter || r.block_id === blockFilter)
        .filter((r) => !search || r.room_number.toLowerCase().includes(search.toLowerCase())),
    [rooms.data, blockFilter, search],
  );

  const toggle = (id: string) => setRoomIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!roomIds.length) e.rooms = 'Select at least one room.';
    if (!date) e.date = 'Pick a date.';
    else if (date < todayISO()) e.date = 'Date cannot be in the past.';
    if (!staffId) e.staff = 'Assign a staff member.';
    const checklist = customChecklist ? items.map((s) => s.trim()).filter(Boolean) : [];
    if (customChecklist && !checklist.length) e.checklist = 'Add at least one checklist item.';
    setErrors(e);
    if (Object.keys(e).length || !hostelId) return;

    setSaving(true);
    let created = 0;
    const failures: string[] = [];
    for (const roomId of roomIds) {
      try {
        await cleaningService.createTask({
          hostel_id: hostelId,
          room_id: roomId,
          assigned_staff_id: staffId,
          service_type: service,
          scheduled_date: date,
          scheduled_time: time || null,
          checklist: checklist.map((label) => ({ label })),
        });
        created++;
      } catch (err) {
        const room = rooms.data?.find((r) => r.id === roomId)?.room_number ?? 'room';
        failures.push(`${room}: ${errorMessage(err)}`);
      }
    }
    setSaving(false);
    await Promise.all(taskKeys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    if (created) toast.success(`Scheduled ${created} cleaning task${created > 1 ? 's' : ''}`, 'Assigned staff have been notified.');
    if (failures.length) toast.error('Some tasks could not be created', failures.slice(0, 3).join(' · '));
    if (!failures.length) onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Schedule cleaning"
      description="Create cleaning tasks and assign them to housekeeping staff."
      icon={<ClipboardPlus className="text-brand-600" />}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            {roomIds.length > 1 ? `Schedule ${roomIds.length} tasks` : 'Schedule task'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Rooms" required error={errors.rooms} hint={`${roomIds.length} selected`}>
          {() => (
            <div className="rounded-lg border border-line-strong">
              <div className="flex flex-col gap-2 border-b border-line p-2 sm:flex-row">
                <SearchInput value={search} onChange={setSearch} placeholder="Search room" className="flex-1" />
                <Select value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} aria-label="Filter by block" className="sm:w-36">
                  <option value="">All blocks</option>
                  {blocks.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.block_name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="scrollbar-thin grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto p-2 sm:grid-cols-5">
                {rooms.isLoading && <p className="col-span-full p-2 text-[13px] text-ink-3">Loading rooms…</p>}
                {!rooms.isLoading && selectable.length === 0 && (
                  <p className="col-span-full p-2 text-[13px] text-ink-3">No rooms match. Create rooms first under Rooms.</p>
                )}
                {selectable.map((r) => {
                  const on = roomIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggle(r.id)}
                      aria-pressed={on}
                      className={cn(
                        'flex h-12 flex-col items-center justify-center rounded-md border text-[12.5px] transition-colors',
                        on ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700' : 'border-line hover:bg-subtle',
                      )}
                    >
                      {r.room_number}
                      <span className={cn('text-[10.5px] font-normal', on ? 'text-brand-600' : 'text-ink-4')}>
                        {r.status === 'maintenance' ? 'Maintenance' : `${r.occupancy}/${r.capacity}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Field>

        <Field label="Service type" required>
          {(id) => (
            <Select id={id} value={service} onChange={(e) => setService(e.target.value)}>
              {SERVICE_TYPES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" required error={errors.date}>
            {(id, d) => <Input id={id} aria-describedby={d} type="date" min={todayISO()} value={date} invalid={!!errors.date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label="Time">
            {(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
          </Field>
          <Field label="Assign to" required error={errors.staff}>
            {(id, d) => (
              <Select id={id} aria-describedby={d} value={staffId} invalid={!!errors.staff} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Select staff</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} · {s.staff ? SHIFT[s.staff.shift].split(' ·')[0] : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {staff.length === 0 && (
          <InlineAlert tone="warning">No active staff yet. Invite housekeeping staff from the Staff page first.</InlineAlert>
        )}

        <div className="rounded-lg border border-line p-3">
          <Checkbox
            label="Use a custom checklist"
            description="By default a standard checklist for the selected service type is used."
            checked={customChecklist}
            onChange={(e) => setCustomChecklist(e.target.checked)}
          />
          {customChecklist && (
            <div className="mt-3 space-y-2">
              {items.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={it}
                    placeholder={`Checklist item ${i + 1}`}
                    aria-label={`Checklist item ${i + 1}`}
                    onChange={(e) => setItems(items.map((x, idx) => (idx === i ? e.target.value : x)))}
                  />
                  <Button variant="ghost" aria-label="Remove item" icon={<Trash2 />} disabled={items.length === 1}
                    onClick={() => setItems(items.filter((_, idx) => idx !== i))} />
                </div>
              ))}
              {errors.checklist && <p className="text-[12.5px] text-danger-600">{errors.checklist}</p>}
              <Button size="sm" variant="ghost" icon={<Plus />} disabled={items.length >= 15} onClick={() => setItems([...items, ''])}>
                Add item
              </Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Warden: reassign / reschedule an open task
// ---------------------------------------------------------------------------
export function EditTaskDialog({ task, open, onClose }: { task: CleaningTask; open: boolean; onClose: () => void }) {
  const staff = useAssignableStaff();
  const [staffId, setStaffId] = useState(task.assigned_staff_id ?? '');
  const [date, setDate] = useState(task.scheduled_date);
  const [time, setTime] = useState(task.scheduled_time?.slice(0, 5) ?? '');
  const [service, setService] = useState(task.service_type);

  useEffect(() => {
    if (open) {
      setStaffId(task.assigned_staff_id ?? '');
      setDate(task.scheduled_date);
      setTime(task.scheduled_time?.slice(0, 5) ?? '');
      setService(task.service_type);
    }
  }, [open, task]);

  const save = useAction(
    () =>
      cleaningService.updateTask(task.id, {
        assigned_staff_id: staffId || null,
        scheduled_date: date,
        scheduled_time: time || null,
        ...(task.status !== 'in_progress' ? { service_type: service } : {}),
      }),
    { success: 'Task updated', invalidate: [...taskKeys, ['task', task.id]], onSuccess: onClose },
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Reassign or reschedule ${task.task_code}`}
      description={task.status === 'in_progress' ? 'Cleaning has started — service type is locked.' : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={!staffId || !date} onClick={() => save.mutate(undefined)}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Assigned staff" required>
          {(id) => (
            <Select id={id} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Select staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date" required>
            {(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label="Time">
            {(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
          </Field>
        </div>
        <Field label="Service type">
          {(id) => (
            <Select id={id} value={service} disabled={task.status === 'in_progress'} onChange={(e) => setService(e.target.value)}>
              {[...new Set([task.service_type, ...SERVICE_TYPES])].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Resident: verify
// ---------------------------------------------------------------------------
export function VerifyDialog({ task, open, onClose }: { task: CleaningTask; open: boolean; onClose: () => void }) {
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) setNote('');
  }, [open]);
  const verify = useAction(() => cleaningService.verify(task.id, note.trim()), {
    success: 'Cleaning verified — thank you!',
    invalidate: [...taskKeys, ['task', task.id]],
    onSuccess: onClose,
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      icon={<CheckCircle2 className="text-success-600" />}
      title={`Confirm cleaning of ${task.room?.room_number ?? 'your room'}`}
      description="Confirm that the room was cleaned to standard. This closes the task."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={verify.isPending} onClick={() => verify.mutate(undefined)}>
            Confirm & verify
          </Button>
        </>
      }
    >
      <Field label="Note for the staff (optional)" hint="e.g. what was done well">
        {(id, d) => <Textarea id={id} aria-describedby={d} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Resident: dispute
// ---------------------------------------------------------------------------
export function DisputeDialog({ task, open, onClose }: { task: CleaningTask; open: boolean; onClose: () => void }) {
  const { nameOf } = useDirectory();
  const [reason, setReason] = useState(DISPUTE_REASONS[0]);
  const [details, setDetails] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [declared, setDeclared] = useState(false);
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (open) {
      setReason(DISPUTE_REASONS[0]);
      setDetails('');
      setFiles([]);
      setDeclared(false);
      setTouched(false);
      setProgress(null);
    }
  }, [open]);

  const detailsError = details.trim().length < 10 ? 'Describe the problem in at least 10 characters.' : null;

  const submit = useAction(
    async () => {
      let failed = 0;
      for (let i = 0; i < files.length; i++) {
        setProgress(`Uploading photo ${i + 1} of ${files.length}…`);
        try {
          await cleaningService.addEvidence(task.id, files[i], 'dispute_evidence', reason);
        } catch {
          failed++;
        }
      }
      setProgress('Submitting dispute…');
      await cleaningService.dispute(task.id, reason, details.trim());
      return failed;
    },
    {
      success: (failed) => (failed ? null : 'Dispute submitted — the warden has been alerted'),
      invalidate: [...taskKeys, ['task', task.id]],
      onSuccess: (failed) => {
        if (failed) toast.error('Dispute submitted, but some photos failed to upload', 'You can add them again from the task.');
        onClose();
      },
    },
  );

  return (
    <Dialog
      open={open}
      onClose={() => !submit.isPending && onClose()}
      size="lg"
      icon={<Flag className="text-danger-600" />}
      title={`Report a problem with ${task.room?.room_number ?? 'your room'}`}
      description={
        <>
          Your dispute alerts the warden and {nameOf(task.assigned_staff_id, 'the assigned staff member')}. The warden will
          schedule a re-clean or review it with you.
        </>
      }
      footer={
        <>
          <Button onClick={onClose} disabled={submit.isPending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={submit.isPending}
            onClick={() => {
              setTouched(true);
              if (!detailsError && declared) submit.mutate(undefined);
            }}
          >
            Submit dispute
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="What was the problem?" required>
          {() => (
            <ChoiceGroup
              name="reason"
              columns={2}
              value={reason}
              onChange={setReason}
              options={DISPUTE_REASONS.map((r) => ({ value: r, label: r }))}
            />
          )}
        </Field>
        <Field label="Details" required error={touched ? detailsError : null}>
          {(id, d) => (
            <Textarea
              id={id}
              aria-describedby={d}
              rows={3}
              maxLength={1000}
              placeholder="e.g. The corner behind the study desk was not mopped."
              value={details}
              invalid={touched && !!detailsError}
              onChange={(e) => setDetails(e.target.value)}
            />
          )}
        </Field>
        <Field label="Photo evidence (optional)">
          {() => <PhotoPicker files={files} onChange={setFiles} max={3} capture />}
        </Field>
        <div>
          <Checkbox
            checked={declared}
            onChange={(e) => setDeclared(e.target.checked)}
            label="I confirm this report is accurate and the photos were taken in my room."
          />
          {touched && !declared && <p className="mt-1 text-[12.5px] text-danger-600">Please confirm before submitting.</p>}
        </div>
        {progress && submit.isPending && <p className="text-[12.5px] text-ink-3">{progress}</p>}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Warden: resolve dispute
// ---------------------------------------------------------------------------
export function ResolveDisputeDialog({ task, open, onClose }: { task: CleaningTask; open: boolean; onClose: () => void }) {
  const staff = useAssignableStaff();
  const [mode, setMode] = useState<'reclean' | 'dismiss'>('reclean');
  const [staffId, setStaffId] = useState(task.assigned_staff_id ?? '');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(task.scheduled_time?.slice(0, 5) ?? '');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setMode('reclean');
      setStaffId(task.assigned_staff_id ?? '');
      setDate(todayISO());
      setNote('');
      setTouched(false);
    }
  }, [open, task.assigned_staff_id]);

  const noteError = mode === 'dismiss' && note.trim().length < 5 ? 'Explain why the dispute is dismissed (shared with the resident).' : null;

  const resolve = useAction(
    () => cleaningService.resolveDispute(task.id, mode, { note, staffId, date, time: time || null }),
    {
      success: mode === 'reclean' ? 'Re-clean scheduled' : 'Dispute dismissed',
      invalidate: [...taskKeys, ['task', task.id]],
      onSuccess: onClose,
    },
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<Gavel className="text-ink-2" />}
      title={`Resolve dispute on ${task.task_code}`}
      description={`Resident reported: ${task.dispute_reason ?? 'quality issue'}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant={mode === 'dismiss' ? 'danger' : 'primary'}
            loading={resolve.isPending}
            onClick={() => {
              setTouched(true);
              if (!noteError && (mode === 'dismiss' || (staffId && date))) resolve.mutate(undefined);
            }}
          >
            {mode === 'reclean' ? 'Schedule re-clean' : 'Dismiss dispute'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ChoiceGroup<'reclean' | 'dismiss'>
          name="resolution"
          columns={2}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'reclean', label: 'Accept & re-clean', hint: 'Reset checklist and send staff back' },
            { value: 'dismiss', label: 'Dismiss', hint: 'Close as verified after inspection' },
          ]}
        />
        {mode === 'reclean' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Staff" required className="sm:col-span-3">
              {(id) => (
                <Select id={id} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                  <option value="">Select staff</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                      {s.id === task.assigned_staff_id ? ' (original)' : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Date" required className="sm:col-span-2">
              {(id) => <Input id={id} type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <Field label="Time">
              {(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
            </Field>
          </div>
        )}
        <Field label={mode === 'reclean' ? 'Instructions for staff (optional)' : 'Reason'} required={mode === 'dismiss'} error={touched ? noteError : null}>
          {(id, d) => (
            <Textarea id={id} aria-describedby={d} rows={3} maxLength={1000} value={note} invalid={touched && !!noteError}
              onChange={(e) => setNote(e.target.value)} />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
