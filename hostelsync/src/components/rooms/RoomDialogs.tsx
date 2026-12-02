import { useEffect, useMemo, useState } from 'react';
import { BedDouble, Building2, UserPlus } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Field';
import { InlineAlert } from '../ui/States';
import { useAction } from '../../hooks/useAction';
import { useBlocks, useResidents, useRooms } from '../../hooks/queries';
import { useCurrentUser } from '../../context/AuthContext';
import { roomService, type RoomInput } from '../../services/roomService';
import { ROOM_STATUS, ROOM_TYPE } from '../../lib/constants';
import type { Profile, Room, RoomStatus, RoomType } from '../../lib/types';
import { isRoomNumber } from '../../lib/validation';
import { todayISO } from '../../lib/format';

const roomKeys = [['rooms'], ['report'], ['residents'], ['allocations', true], ['allocations', false]];
const DEFAULT_CAPACITY: Record<RoomType, number> = { single: 1, double: 2, triple: 3, quad: 4, dormitory: 6 };

export function BlockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { hostelId } = useCurrentUser();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setName('');
      setCode('');
      setTouched(false);
    }
  }, [open]);
  const codeError = !/^[A-Za-z0-9-]{1,10}$/.test(code.trim()) ? 'Use 1–10 letters, numbers or dashes.' : null;
  const nameError = !name.trim() ? 'Enter a block name.' : null;
  const save = useAction(() => roomService.createBlock(hostelId!, name, code), {
    success: 'Block added',
    invalidate: [['blocks']],
    onSuccess: onClose,
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      icon={<Building2 className="text-ink-2" />}
      title="Add block"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (!codeError && !nameError) save.mutate(undefined); }}>
            Add block
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-4">
        <Field label="Name" required className="col-span-2" error={touched ? nameError : null}>
          {(id, d) => <Input id={id} aria-describedby={d} placeholder="Block A" value={name} invalid={touched && !!nameError} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Code" required error={touched ? codeError : null}>
          {(id, d) => <Input id={id} aria-describedby={d} placeholder="A" value={code} invalid={touched && !!codeError} onChange={(e) => setCode(e.target.value.toUpperCase())} />}
        </Field>
      </div>
    </Dialog>
  );
}

export function RoomDialog({ open, onClose, room }: { open: boolean; onClose: () => void; room?: Room | null }) {
  const { hostelId } = useCurrentUser();
  const blocks = useBlocks();
  const empty: RoomInput = { block_id: '', room_number: '', floor: 1, room_type: 'double', capacity: 2, status: 'active', notes: '' };
  const [form, setForm] = useState<RoomInput>(empty);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    setForm(
      room
        ? {
            block_id: room.block_id,
            room_number: room.room_number,
            floor: room.floor,
            room_type: room.room_type,
            capacity: room.capacity,
            status: room.status,
            notes: room.notes ?? '',
          }
        : { ...empty, block_id: blocks.data?.[0]?.id ?? '' },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, room]);

  const errors = {
    block_id: !form.block_id ? 'Select a block.' : null,
    room_number: !isRoomNumber(form.room_number) ? 'Use letters, numbers and dashes (e.g. A-101).' : null,
    capacity:
      form.capacity < 1 || form.capacity > 20
        ? 'Capacity must be between 1 and 20.'
        : room && form.capacity < room.occupancy
          ? `Room currently has ${room.occupancy} resident(s).`
          : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = useAction(
    () => {
      const payload = { ...form, notes: form.notes?.trim() || null };
      return room ? roomService.updateRoom(room.id, payload) : roomService.createRoom(hostelId!, payload);
    },
    { success: room ? 'Room updated' : 'Room created', invalidate: [...roomKeys, ['room', room?.id ?? '']], onSuccess: onClose },
  );

  const set = <K extends keyof RoomInput>(k: K, v: RoomInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<BedDouble className="text-ink-2" />}
      title={room ? `Edit room ${room.room_number}` : 'Add room'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (valid) save.mutate(undefined); }}>
            {room ? 'Save changes' : 'Create room'}
          </Button>
        </>
      }
    >
      {blocks.data?.length === 0 ? (
        <InlineAlert tone="warning">Add a block before creating rooms.</InlineAlert>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Room number" required error={touched ? errors.room_number : null}>
            {(id, d) => <Input id={id} aria-describedby={d} placeholder="A-101" value={form.room_number} invalid={touched && !!errors.room_number} onChange={(e) => set('room_number', e.target.value.toUpperCase())} />}
          </Field>
          <Field label="Block" required error={touched ? errors.block_id : null}>
            {(id) => (
              <Select id={id} value={form.block_id} onChange={(e) => set('block_id', e.target.value)}>
                <option value="">Select block</option>
                {blocks.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.block_name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Floor">
            {(id) => <Input id={id} type="number" min={-2} max={200} value={form.floor} onChange={(e) => set('floor', Number(e.target.value) || 0)} />}
          </Field>
          <Field label="Room type">
            {(id) => (
              <Select
                id={id}
                value={form.room_type}
                onChange={(e) => {
                  const t = e.target.value as RoomType;
                  setForm((f) => ({ ...f, room_type: t, capacity: room ? f.capacity : DEFAULT_CAPACITY[t] }));
                }}
              >
                {(Object.keys(ROOM_TYPE) as RoomType[]).map((t) => (
                  <option key={t} value={t}>
                    {ROOM_TYPE[t]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Capacity (beds)" required error={touched ? errors.capacity : null}>
            {(id, d) => <Input id={id} aria-describedby={d} type="number" min={1} max={20} value={form.capacity} invalid={touched && !!errors.capacity} onChange={(e) => set('capacity', Number(e.target.value))} />}
          </Field>
          <Field label="Status" hint="Maintenance and inactive rooms can’t receive new residents.">
            {(id, d) => (
              <Select id={id} aria-describedby={d} value={form.status} onChange={(e) => set('status', e.target.value as RoomStatus)}>
                {(Object.keys(ROOM_STATUS) as RoomStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {ROOM_STATUS[s].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            {(id) => <Textarea id={id} rows={2} maxLength={500} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />}
          </Field>
        </div>
      )}
    </Dialog>
  );
}

/** Allocate a resident to a room. Either the resident or the room can be preset. */
export function AllocateDialog({
  open,
  onClose,
  resident,
  room,
}: {
  open: boolean;
  onClose: () => void;
  resident?: Profile | null;
  room?: Room | null;
}) {
  const rooms = useRooms(open);
  const residents = useResidents();
  const [residentId, setResidentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setResidentId(resident?.id ?? '');
      setRoomId(room?.id ?? '');
      setDate(todayISO());
      setNotes('');
    }
  }, [open, resident, room]);

  const selectedResident = resident ?? residents.data?.find((r) => r.id === residentId);
  const available = useMemo(
    () => (rooms.data ?? []).filter((r) => r.status === 'active' && r.occupancy < r.capacity && r.id !== selectedResident?.room_id),
    [rooms.data, selectedResident?.room_id],
  );
  const suggested = selectedResident?.requested_room
    ? available.find((r) => r.room_number.toUpperCase() === selectedResident.requested_room!.toUpperCase())
    : undefined;

  const candidates = (residents.data ?? []).filter((r) => r.account_status === 'active' && r.id !== undefined && (!room || r.room_id !== room.id));

  const save = useAction(() => roomService.allocate(residentId, roomId, date, notes), {
    success: selectedResident?.room_id ? 'Room changed' : 'Room allocated — resident notified',
    invalidate: [...roomKeys, ['room', roomId], ['directory']],
    onSuccess: onClose,
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<UserPlus className="text-brand-600" />}
      title={selectedResident?.room_id ? `Change room for ${selectedResident.full_name}` : 'Allocate room'}
      description="Capacity and duplicate allocations are checked by the database."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={!residentId || !roomId || !date} onClick={() => save.mutate(undefined)}>
            {selectedResident?.room_id ? 'Move resident' : 'Allocate'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Resident" required>
          {(id) => (
            <Select id={id} value={residentId} disabled={!!resident} onChange={(e) => setResidentId(e.target.value)}>
              <option value="">Select resident</option>
              {(resident ? [resident] : candidates).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.full_name}
                  {r.roll_number ? ` · ${r.roll_number}` : ''}
                  {r.room_id ? ' (has a room)' : r.requested_room ? ` · requested ${r.requested_room}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Room"
          required
          hint={suggested && roomId !== suggested.id ? undefined : available.length ? `${available.length} rooms with free beds` : undefined}
        >
          {(id) => (
            <Select id={id} value={roomId} disabled={!!room} onChange={(e) => setRoomId(e.target.value)}>
              <option value="">Select room</option>
              {(room ? [room] : available).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_number} · {ROOM_TYPE[r.room_type]} · {r.capacity - r.occupancy} free
                </option>
              ))}
            </Select>
          )}
        </Field>
        {suggested && roomId !== suggested.id && (
          <InlineAlert
            tone="info"
            action={
              <Button size="sm" onClick={() => setRoomId(suggested.id)}>
                Use {suggested.room_number}
              </Button>
            }
          >
            Resident requested room {suggested.room_number}, which has a free bed.
          </InlineAlert>
        )}
        {!room && rooms.isSuccess && available.length === 0 && <InlineAlert tone="warning">No active rooms have free beds.</InlineAlert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Allocation date" required>
            {(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label="Note">
            {(id) => <Input id={id} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
