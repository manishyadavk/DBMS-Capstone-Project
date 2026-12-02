import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, BedDouble, LogOut, MoreHorizontal, RotateCcw, UserCog, Users } from 'lucide-react';
import { useResidents, useRooms } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { Avatar, ConfirmDialog, PageHeader, SearchInput, Tabs, Pagination } from '../components/ui/Misc';
import { Button, IconButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Menu } from '../components/ui/Menu';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { AllocateDialog } from '../components/rooms/RoomDialogs';
import { PromoteStaffDialog } from '../components/staff/StaffDialogs';
import { profileService } from '../services/profileService';
import { roomService } from '../services/roomService';
import type { Profile } from '../lib/types';
import { formatDate, todayISO } from '../lib/format';

type Filter = 'all' | 'unallocated' | 'allocated' | 'suspended';
const PAGE = 25;

export default function ResidentsPage() {
  const [params, setParams] = useSearchParams();
  const filter = (params.get('filter') as Filter) || 'all';
  const residents = useResidents();
  const rooms = useRooms();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [allocating, setAllocating] = useState<Profile | null>(null);
  const [vacating, setVacating] = useState<Profile | null>(null);
  const [suspending, setSuspending] = useState<Profile | null>(null);
  const [promoting, setPromoting] = useState<Profile | null>(null);

  const roomName = (id: string | null) => rooms.data?.find((r) => r.id === id)?.room_number;
  const all = residents.data ?? [];
  const groups: Record<Filter, Profile[]> = {
    all,
    unallocated: all.filter((r) => !r.room_id && r.account_status === 'active'),
    allocated: all.filter((r) => !!r.room_id),
    suspended: all.filter((r) => r.account_status === 'suspended'),
  };
  const q = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      groups[filter].filter(
        (r) =>
          !q ||
          r.full_name.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          (r.roll_number ?? '').toLowerCase().includes(q) ||
          (roomName(r.room_id) ?? r.requested_room ?? '').toLowerCase().includes(q),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [residents.data, rooms.data, filter, q],
  );
  const pageRows = visible.slice(page * PAGE, page * PAGE + PAGE);

  const keys = [['residents'], ['rooms'], ['allocations', true], ['allocations', false], ['report'], ['directory']];
  const vacate = useAction((p: { id: string; note: string }) => roomService.vacate(p.id, todayISO(), p.note), {
    success: 'Allocation ended',
    invalidate: keys,
    onSuccess: () => setVacating(null),
  });
  const setStatus = useAction((p: { id: string; status: 'active' | 'suspended' }) => profileService.setAccountStatus(p.id, p.status), {
    success: (_r, p) => (p.status === 'suspended' ? 'Account suspended' : 'Account reactivated'),
    invalidate: keys,
    onSuccess: () => setSuspending(null),
  });

  return (
    <>
      <PageHeader title="Residents" description="Everyone registered to your hostel, their rooms and account status." />
      <Card>
        <div className="border-b border-line px-2 sm:px-3">
          <Tabs<Filter>
            value={filter}
            onChange={(v) => {
              setPage(0);
              setParams({ filter: v }, { replace: true });
            }}
            items={[
              { value: 'all', label: 'All', count: groups.all.length },
              { value: 'unallocated', label: 'Awaiting room', count: groups.unallocated.length },
              { value: 'allocated', label: 'Allocated', count: groups.allocated.length },
              { value: 'suspended', label: 'Suspended', count: groups.suspended.length },
            ]}
          />
        </div>
        <div className="border-b border-line p-3 sm:px-5">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Search name, e-mail, roll number or room" className="sm:w-80" />
        </div>
        {residents.isLoading ? (
          <ListSkeleton rows={6} />
        ) : residents.isError ? (
          <ErrorState error={residents.error} onRetry={() => residents.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title={q ? 'No residents match your search' : filter === 'unallocated' ? 'Everyone has a room' : 'No residents yet'}
            description={!q && filter === 'all' ? 'Residents appear here after they sign up and select your hostel.' : undefined}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-line bg-subtle/60 text-[12px] font-medium text-ink-3">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Resident</th>
                    <th className="px-3 py-2.5 font-medium">Roll no.</th>
                    <th className="px-3 py-2.5 font-medium">Room</th>
                    <th className="px-3 py-2.5 font-medium">Phone</th>
                    <th className="px-3 py-2.5 font-medium">Joined</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="w-12 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pageRows.map((r) => (
                    <tr key={r.id} className="hover:bg-subtle/40">
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.full_name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{r.full_name}</p>
                            <p className="truncate text-[12px] text-ink-3">{r.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-ink-2">{r.roll_number ?? '—'}</td>
                      <td className="px-3 py-2.5">
                        <RoomCell resident={r} roomName={roomName(r.room_id)} onAllocate={() => setAllocating(r)} />
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">{r.phone ?? '—'}</td>
                      <td className="px-3 py-2.5 text-ink-3">{formatDate(r.created_at)}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={r.account_status === 'active' ? 'success' : 'danger'}>{r.account_status === 'active' ? 'Active' : 'Suspended'}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowMenu r={r} onAllocate={setAllocating} onVacate={setVacating} onSuspend={setSuspending} onPromote={setPromoting}
                          onReactivate={(p) => setStatus.mutate({ id: p.id, status: 'active' })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <ul className="divide-y divide-line md:hidden">
              {pageRows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                  <Avatar name={r.full_name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{r.full_name}</p>
                    <p className="truncate text-[12px] text-ink-3">
                      {r.roll_number ?? '—'} · {r.phone ?? 'no phone'}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <RoomCell resident={r} roomName={roomName(r.room_id)} onAllocate={() => setAllocating(r)} />
                      {r.account_status === 'suspended' && <Badge tone="danger">Suspended</Badge>}
                    </div>
                  </div>
                  <RowMenu r={r} onAllocate={setAllocating} onVacate={setVacating} onSuspend={setSuspending} onPromote={setPromoting}
                    onReactivate={(p) => setStatus.mutate({ id: p.id, status: 'active' })} />
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={PAGE} total={visible.length} onPage={setPage} />
          </>
        )}
      </Card>

      <AllocateDialog open={!!allocating} resident={allocating} onClose={() => setAllocating(null)} />
      <PromoteStaffDialog user={promoting} onClose={() => setPromoting(null)} />
      <ConfirmDialog
        open={!!vacating}
        onClose={() => setVacating(null)}
        title={`End allocation for ${vacating?.full_name ?? ''}?`}
        description={`Frees their bed in ${roomName(vacating?.room_id ?? null) ?? 'their room'} as of today.`}
        noteLabel="Note (optional)"
        tone="danger"
        confirmLabel="Vacate room"
        loading={vacate.isPending}
        onConfirm={(note) => vacating && vacate.mutate({ id: vacating.id, note })}
      />
      <ConfirmDialog
        open={!!suspending}
        onClose={() => setSuspending(null)}
        title={`Suspend ${suspending?.full_name ?? ''}?`}
        description="They will be signed out of all data immediately. Their room allocation is kept."
        tone="danger"
        confirmLabel="Suspend account"
        loading={setStatus.isPending}
        onConfirm={() => suspending && setStatus.mutate({ id: suspending.id, status: 'suspended' })}
      />
    </>
  );
}

function RoomCell({ resident: r, roomName, onAllocate }: { resident: Profile; roomName?: string; onAllocate: () => void }) {
  if (r.room_id) return <Badge tone="brand">{roomName ?? 'Allocated'}</Badge>;
  if (r.account_status !== 'active') return <span className="text-ink-4">—</span>;
  return (
    <Button size="sm" icon={<BedDouble />} onClick={onAllocate}>
      Allocate{r.requested_room ? ` (wants ${r.requested_room})` : ''}
    </Button>
  );
}

function RowMenu({
  r,
  onAllocate,
  onVacate,
  onSuspend,
  onReactivate,
  onPromote,
}: {
  r: Profile;
  onAllocate: (p: Profile) => void;
  onVacate: (p: Profile) => void;
  onSuspend: (p: Profile) => void;
  onReactivate: (p: Profile) => void;
  onPromote: (p: Profile) => void;
}) {
  return (
    <Menu
      trigger={({ toggle }) => (
        <IconButton label={`Actions for ${r.full_name}`} size="sm" onClick={toggle}>
          <MoreHorizontal />
        </IconButton>
      )}
      items={[
        { label: r.room_id ? 'Change room' : 'Allocate room', icon: <BedDouble />, onSelect: () => onAllocate(r), disabled: r.account_status !== 'active' },
        ...(r.room_id ? [{ label: 'Vacate room', icon: <LogOut />, onSelect: () => onVacate(r) }] : []),
        ...(!r.room_id && r.account_status === 'active'
          ? [{ label: 'Convert to staff', icon: <UserCog />, onSelect: () => onPromote(r) }]
          : []),
        'divider' as const,
        r.account_status === 'active'
          ? { label: 'Suspend account', icon: <Ban />, onSelect: () => onSuspend(r), danger: true }
          : { label: 'Reactivate account', icon: <RotateCcw />, onSelect: () => onReactivate(r) },
      ]}
    />
  );
}
