import { useState } from 'react';
import { Armchair, Pencil, Plus, Trash2 } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button, IconButton } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Field, Input, Select } from '../ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '../ui/States';
import { useAssets } from '../../hooks/queries';
import { useAction } from '../../hooks/useAction';
import { useCurrentUser } from '../../context/AuthContext';
import { roomService, type AssetInput } from '../../services/roomService';
import { ASSET_CONDITION } from '../../lib/constants';
import type { AssetCondition, Room, RoomAsset } from '../../lib/types';
import { formatDate, todayISO } from '../../lib/format';

/** Fixture inventory for a room. Wardens can edit; residents/staff read only. */
export function RoomAssetsDialog({ room, open, onClose }: { room: Pick<Room, 'id' | 'room_number' | 'hostel_id'> | null; open: boolean; onClose: () => void }) {
  const { role } = useCurrentUser();
  const canEdit = role === 'warden';
  const assets = useAssets(open && room ? room.id : null);
  const [editing, setEditing] = useState<RoomAsset | 'new' | null>(null);
  const remove = useAction((id: string) => roomService.deleteAsset(id), {
    success: 'Asset removed',
    invalidate: [['assets', room?.id ?? '']],
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      icon={<Armchair className="text-ink-2" />}
      title={`Room ${room?.room_number ?? ''} · Fixtures & assets`}
      description="Furniture and fittings recorded for this room."
      footer={
        <>
          {canEdit && !editing && (
            <Button icon={<Plus />} onClick={() => setEditing('new')}>
              Add asset
            </Button>
          )}
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      {editing && room ? (
        <AssetForm room={room} asset={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
      ) : assets.isLoading ? (
        <ListSkeleton rows={3} />
      ) : assets.isError ? (
        <ErrorState error={assets.error} onRetry={() => assets.refetch()} />
      ) : !assets.data?.length ? (
        <EmptyState
          compact
          icon={<Armchair />}
          title="No assets recorded"
          description={canEdit ? 'Add the furniture and fittings in this room.' : 'Your warden hasn’t recorded the room inventory yet.'}
        />
      ) : (
        <ul className="-mx-5 divide-y divide-line">
          {assets.data.map((a) => (
            <li key={a.id} className="flex items-start gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-medium">
                  {a.name}
                  {a.quantity > 1 && <span className="font-normal text-ink-3"> × {a.quantity}</span>}
                </p>
                <p className="text-[12.5px] text-ink-3">
                  {a.asset_code && <span className="font-mono">{a.asset_code} · </span>}
                  Inspected {formatDate(a.last_inspected_at)}
                  {a.notes && ` · ${a.notes}`}
                </p>
              </div>
              <Badge tone={ASSET_CONDITION[a.condition].tone}>{ASSET_CONDITION[a.condition].label}</Badge>
              {canEdit && (
                <div className="flex">
                  <IconButton label={`Edit ${a.name}`} size="sm" onClick={() => setEditing(a)}>
                    <Pencil />
                  </IconButton>
                  <IconButton label={`Delete ${a.name}`} size="sm" onClick={() => remove.mutate(a.id)}>
                    <Trash2 />
                  </IconButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function AssetForm({ room, asset, onDone }: { room: Pick<Room, 'id' | 'hostel_id'>; asset: RoomAsset | null; onDone: () => void }) {
  const [form, setForm] = useState<AssetInput>({
    name: asset?.name ?? '',
    asset_code: asset?.asset_code ?? '',
    quantity: asset?.quantity ?? 1,
    condition: asset?.condition ?? 'good',
    last_inspected_at: asset?.last_inspected_at ?? todayISO(),
    notes: asset?.notes ?? '',
  });
  const [touched, setTouched] = useState(false);
  const nameError = form.name.trim().length < 2 ? 'Enter the asset name.' : null;
  const save = useAction(
    () => {
      const payload = { ...form, name: form.name.trim(), asset_code: form.asset_code?.trim() || null, notes: form.notes?.trim() || null };
      return asset ? roomService.updateAsset(asset.id, payload) : roomService.createAsset(room.id, room.hostel_id, payload);
    },
    { success: asset ? 'Asset updated' : 'Asset added', invalidate: [['assets', room.id]], onSuccess: onDone },
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" required error={touched ? nameError : null} className="sm:col-span-2">
          {(id, d) => <Input id={id} aria-describedby={d} value={form.name} invalid={touched && !!nameError} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="Quantity">
          {(id) => (
            <Input id={id} type="number" min={1} max={50} value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
          )}
        </Field>
        <Field label="Asset code">
          {(id) => <Input id={id} value={form.asset_code ?? ''} onChange={(e) => setForm({ ...form, asset_code: e.target.value })} />}
        </Field>
        <Field label="Condition">
          {(id) => (
            <Select id={id} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as AssetCondition })}>
              {(Object.keys(ASSET_CONDITION) as AssetCondition[]).map((c) => (
                <option key={c} value={c}>
                  {ASSET_CONDITION[c].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Last inspected">
          {(id) => <Input id={id} type="date" value={form.last_inspected_at ?? ''} onChange={(e) => setForm({ ...form, last_inspected_at: e.target.value || null })} />}
        </Field>
      </div>
      <Field label="Notes">
        {(id) => <Input id={id} maxLength={300} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Back</Button>
        <Button variant="primary" loading={save.isPending} onClick={() => { setTouched(true); if (!nameError) save.mutate(undefined); }}>
          {asset ? 'Save asset' : 'Add asset'}
        </Button>
      </div>
    </div>
  );
}
