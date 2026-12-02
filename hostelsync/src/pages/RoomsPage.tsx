import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Armchair, BedDouble, Building2, CalendarPlus, LogOut, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useAllocations, useBlocks, useDirectory, useResidents, useRooms, useTasks } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { PageHeader, SearchInput, StatCard, ConfirmDialog, Avatar, Progress } from '../components/ui/Misc';
import { Button, IconButton } from '../components/ui/Button';
import { Card, DetailRow } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/Field';
import { Sheet } from '../components/ui/Dialog';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { AllocateDialog, BlockDialog, RoomDialog } from '../components/rooms/RoomDialogs';
import { RoomAssetsDialog } from '../components/rooms/RoomAssetsDialog';
import { ScheduleTaskDialog } from '../components/cleaning/CleaningDialogs';
import { CleaningStatusBadge } from '../components/cleaning/shared';
import { roomService } from '../services/roomService';
import { ROOM_STATUS, ROOM_TYPE } from '../lib/constants';
import type { Profile, Room } from '../lib/types';
import { cn, formatDate, formatSchedule, todayISO } from '../lib/format';

type Occ = '' | 'vacant' | 'partial' | 'full' | 'maintenance';

export default function RoomsPage() {
  const rooms = useRooms();
  const blocks = useBlocks();
  const [params, setParams] = useSearchParams();
  const [block, setBlock] = useState('');
  const [floor, setFloor] = useState('');
  const [occ, setOcc] = useState<Occ>('');
  const [search, setSearch] = useState('');
  const [roomDialog, setRoomDialog] = useState<{ open: boolean; room?: Room | null }>({ open: false });
  const [blockOpen, setBlockOpen] = useState(false);
  const selectedId = params.get('room');

  const list = useMemo(() => rooms.data ?? [], [rooms.data]);
  const floors = useMemo(() => [...new Set(list.map((r) => r.floor))].sort((a, b) => a - b), [list]);
  const visible = list.filter(
    (r) =>
      (!block || r.block_id === block) &&
      (floor === '' || r.floor === Number(floor)) &&
      (!search || r.room_number.toLowerCase().includes(search.toLowerCase())) &&
      (!occ ||
        (occ === 'maintenance' ? r.status !== 'active' : r.status === 'active' &&
          (occ === 'vacant' ? r.occupancy === 0 : occ === 'full' ? r.occupancy >= r.capacity : r.occupancy > 0 && r.occupancy < r.capacity))),
  );

  const active = list.filter((r) => r.status !== 'inactive');
  const beds = active.reduce((a, r) => a + r.capacity, 0);
  const occupied = list.reduce((a, r) => a + r.occupancy, 0);

  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('room', id);
    else next.delete('room');
    setParams(next);
  };

  return (
    <>
      <PageHeader
        title="Rooms & allocations"
        description="Manage rooms, capacity and who lives where."
        actions={
          <>
            <Button icon={<Building2 />} onClick={() => setBlockOpen(true)}>
              Add block
            </Button>
            <Button variant="primary" icon={<Plus />} disabled={!blocks.data?.length} onClick={() => setRoomDialog({ open: true, room: null })}>
              Add room
            </Button>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Rooms" value={rooms.isLoading ? '—' : list.length} hint={`${blocks.data?.length ?? 0} blocks`} icon={<BedDouble />} />
        <StatCard label="Beds occupied" value={rooms.isLoading ? '—' : `${occupied}/${beds}`} hint={beds ? `${Math.round((occupied / beds) * 100)}% occupancy` : undefined} tone="brand" />
        <StatCard label="Vacant rooms" value={rooms.isLoading ? '—' : active.filter((r) => r.status === 'active' && r.occupancy === 0).length} tone="success" />
        <StatCard label="Under maintenance" value={rooms.isLoading ? '—' : list.filter((r) => r.status === 'maintenance').length} tone="warning" />
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search room number" className="sm:w-56" />
          <Select value={block} onChange={(e) => setBlock(e.target.value)} aria-label="Block" className="sm:w-36">
            <option value="">All blocks</option>
            {blocks.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.block_name}
              </option>
            ))}
          </Select>
          <Select value={floor} onChange={(e) => setFloor(e.target.value)} aria-label="Floor" className="sm:w-32">
            <option value="">All floors</option>
            {floors.map((f) => (
              <option key={f} value={f}>
                Floor {f}
              </option>
            ))}
          </Select>
          <Select value={occ} onChange={(e) => setOcc(e.target.value as Occ)} aria-label="Occupancy" className="sm:w-40">
            <option value="">Any occupancy</option>
            <option value="vacant">Vacant</option>
            <option value="partial">Partially occupied</option>
            <option value="full">Full</option>
            <option value="maintenance">Maintenance / inactive</option>
          </Select>
        </div>
        {rooms.isLoading ? (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-5 sm:p-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : rooms.isError ? (
          <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<BedDouble />}
            title="No rooms yet"
            description={blocks.data?.length ? 'Add your first room to start allocating residents.' : 'Start by adding a block (e.g. “Block A”), then add rooms to it.'}
            action={
              blocks.data?.length ? (
                <Button variant="primary" icon={<Plus />} onClick={() => setRoomDialog({ open: true, room: null })}>Add room</Button>
              ) : (
                <Button variant="primary" icon={<Building2 />} onClick={() => setBlockOpen(true)}>Add block</Button>
              )
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState title="No rooms match these filters" />
        ) : (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:p-5 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((r) => {
              const pct = (r.occupancy / r.capacity) * 100;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => select(r.id)}
                  className={cn(
                    'flex flex-col rounded-lg border p-3 text-left transition-colors hover:border-line-strong hover:bg-subtle/50',
                    r.status !== 'active' ? 'border-dashed border-line-strong bg-subtle/40' : 'border-line',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-1">
                    <span className="whitespace-nowrap text-[15px] font-semibold">{r.room_number}</span>
                    {r.status !== 'active' ? (
                      <Badge tone={ROOM_STATUS[r.status].tone}>{ROOM_STATUS[r.status].label}</Badge>
                    ) : r.occupancy >= r.capacity ? (
                      <Badge tone="neutral">Full</Badge>
                    ) : r.occupancy === 0 ? (
                      <Badge tone="success">Vacant</Badge>
                    ) : null}
                  </div>
                  <span className="mt-0.5 text-[12px] text-ink-3">
                    {ROOM_TYPE[r.room_type]} · {r.block?.block_code ? `Block ${r.block.block_code}` : ''} · F{r.floor}
                  </span>
                  <Progress value={pct} className="mt-3" />
                  <span className="tabular mt-1.5 text-[12px] text-ink-2">
                    {r.occupancy}/{r.capacity} beds
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <RoomDetailSheet roomId={selectedId} onClose={() => select(null)} onEdit={(room) => setRoomDialog({ open: true, room })} />
      <RoomDialog open={roomDialog.open} room={roomDialog.room} onClose={() => setRoomDialog({ open: false })} />
      <BlockDialog open={blockOpen} onClose={() => setBlockOpen(false)} />
    </>
  );
}

function RoomDetailSheet({ roomId, onClose, onEdit }: { roomId: string | null; onClose: () => void; onEdit: (r: Room) => void }) {
  const rooms = useRooms();
  const room = rooms.data?.find((r) => r.id === roomId) ?? null;
  const allocations = useAllocations(false);
  const residents = useResidents();
  const tasks = useTasks({ roomId: roomId ?? undefined, limit: 6 }, !!roomId);
  const { nameOf } = useDirectory();
  const [dialog, setDialog] = useState<null | 'allocate' | 'assets' | 'schedule' | 'delete'>(null);
  const [vacating, setVacating] = useState<Profile | null>(null);

  const current = (allocations.data ?? []).filter((a) => a.room_id === roomId && a.status === 'active');
  const past = (allocations.data ?? []).filter((a) => a.room_id === roomId && a.status === 'ended').slice(0, 5);
  const residentById = (id: string) => residents.data?.find((r) => r.id === id);

  const vacate = useAction((p: { id: string; note: string }) => roomService.vacate(p.id, todayISO(), p.note), {
    success: 'Resident vacated',
    invalidate: [['rooms'], ['residents'], ['allocations', true], ['allocations', false], ['report']],
    onSuccess: () => setVacating(null),
  });
  const del = useAction(() => roomService.deleteRoom(roomId!), {
    success: 'Room deleted',
    invalidate: [['rooms'], ['report']],
    onSuccess: () => {
      setDialog(null);
      onClose();
    },
  });

  return (
    <Sheet
      open={!!roomId}
      onClose={onClose}
      title={room ? `Room ${room.room_number}` : 'Room'}
      subtitle={
        room && (
          <>
            <Badge tone={ROOM_STATUS[room.status].tone}>{ROOM_STATUS[room.status].label}</Badge>
            <span>
              {ROOM_TYPE[room.room_type]} · {room.block?.block_name} · Floor {room.floor}
            </span>
          </>
        )
      }
      headerExtra={
        room && (
          <IconButton label="Edit room" onClick={() => onEdit(room)}>
            <Pencil />
          </IconButton>
        )
      }
      footer={
        room && (
          <>
            <Button variant="danger-ghost" icon={<Trash2 />} disabled={room.occupancy > 0} title={room.occupancy > 0 ? 'Vacate residents first' : undefined} onClick={() => setDialog('delete')}>
              Delete
            </Button>
            <Button icon={<Armchair />} onClick={() => setDialog('assets')}>
              Assets
            </Button>
            <Button icon={<CalendarPlus />} onClick={() => setDialog('schedule')}>
              Schedule cleaning
            </Button>
            <Button variant="primary" icon={<UserPlus />} disabled={room.status !== 'active' || room.occupancy >= room.capacity} onClick={() => setDialog('allocate')}>
              Allocate
            </Button>
          </>
        )
      }
    >
      {!room ? (
        <div className="p-5">
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="space-y-6 px-5 py-5">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Residents</h3>
              <span className="tabular text-[12.5px] text-ink-3">
                {room.occupancy}/{room.capacity} beds
              </span>
            </div>
            {current.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line-strong px-3 py-4 text-center text-[13px] text-ink-3">No one is allocated to this room.</p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {current.map((a) => {
                  const p = residentById(a.resident_id);
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                      <Avatar name={p?.full_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium">{p?.full_name ?? 'Resident'}</p>
                        <p className="text-[12px] text-ink-3">
                          {p?.roll_number ?? '—'} · since {formatDate(a.allocation_date)}
                        </p>
                      </div>
                      {p && (
                        <Button size="sm" variant="ghost" icon={<LogOut />} onClick={() => setVacating(p)}>
                          Vacate
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Recent cleaning</h3>
            {tasks.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : (tasks.data ?? []).length === 0 ? (
              <p className="text-[13px] text-ink-3">No cleaning recorded for this room.</p>
            ) : (
              <ul className="space-y-2">
                {(tasks.data ?? []).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <Link to={`/cleaning?task=${t.id}`} className="min-w-0 truncate hover:text-brand-700">
                      {formatSchedule(t.scheduled_date, t.scheduled_time)} · {t.service_type}
                      <span className="text-ink-3"> · {nameOf(t.assigned_staff_id, 'Unassigned')}</span>
                    </Link>
                    <CleaningStatusBadge status={t.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {past.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Previous residents</h3>
              <dl className="divide-y divide-line">
                {past.map((a) => (
                  <DetailRow key={a.id} label={residentById(a.resident_id)?.full_name ?? 'Former resident'}>
                    <span className="font-normal text-ink-3">
                      {formatDate(a.allocation_date)} – {formatDate(a.vacating_date)}
                    </span>
                  </DetailRow>
                ))}
              </dl>
            </section>
          )}

          {room.notes && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Notes</h3>
              <p className="text-[13.5px] text-ink-2">{room.notes}</p>
            </section>
          )}

          <AllocateDialog open={dialog === 'allocate'} onClose={() => setDialog(null)} room={room} />
          <RoomAssetsDialog open={dialog === 'assets'} onClose={() => setDialog(null)} room={room} />
          <ScheduleTaskDialog open={dialog === 'schedule'} onClose={() => setDialog(null)} presetRoomId={room.id} />
          <ConfirmDialog
            open={dialog === 'delete'}
            onClose={() => setDialog(null)}
            title={`Delete room ${room.room_number}?`}
            description="Rooms with allocation or cleaning history can’t be deleted — mark them inactive instead."
            tone="danger"
            confirmLabel="Delete room"
            loading={del.isPending}
            onConfirm={() => del.mutate(undefined)}
          />
          <ConfirmDialog
            open={!!vacating}
            onClose={() => setVacating(null)}
            title={`Vacate ${vacating?.full_name ?? ''}?`}
            description="Ends the allocation today and frees the bed. The resident is notified."
            noteLabel="Note (optional)"
            confirmLabel="Vacate"
            tone="danger"
            loading={vacate.isPending}
            onConfirm={(note) => vacating && vacate.mutate({ id: vacating.id, note })}
          />
        </div>
      )}
    </Sheet>
  );
}
