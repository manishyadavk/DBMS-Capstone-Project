import { useEffect, useState } from 'react';
import { MailPlus, UserCog } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { InlineAlert } from '../ui/States';
import { useAction } from '../../hooks/useAction';
import { useBlocks } from '../../hooks/queries';
import { staffService, type StaffMember } from '../../services/staffService';
import { EMPLOYMENT, SHIFT } from '../../lib/constants';
import type { EmploymentStatus, Profile, StaffShift } from '../../lib/types';
import { isEmail } from '../../lib/validation';

const staffKeys = [['staff'], ['invitations'], ['directory'], ['residents']];

function ShiftAndBlock({
  shift,
  setShift,
  block,
  setBlock,
}: {
  shift: StaffShift;
  setShift: (s: StaffShift) => void;
  block: string;
  setBlock: (b: string) => void;
}) {
  const blocks = useBlocks();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Shift">
        {(id) => (
          <Select id={id} value={shift} onChange={(e) => setShift(e.target.value as StaffShift)}>
            {(Object.keys(SHIFT) as StaffShift[]).map((s) => (
              <option key={s} value={s}>
                {SHIFT[s]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Assigned block">
        {(id) => (
          <Select id={id} value={block} onChange={(e) => setBlock(e.target.value)}>
            <option value="">All blocks</option>
            {blocks.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.block_name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

export function InviteStaffDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [shift, setShift] = useState<StaffShift>('morning');
  const [block, setBlock] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setEmail('');
      setName('');
      setShift('morning');
      setBlock('');
      setTouched(false);
    }
  }, [open]);
  const errors = {
    email: !isEmail(email) ? 'Enter a valid e-mail address.' : null,
    name: name.trim().length < 2 ? 'Enter their full name.' : null,
  };
  const invite = useAction(() => staffService.invite(email, name, shift, block || null), {
    success: 'Invitation created',
    invalidate: staffKeys,
    onSuccess: onClose,
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<MailPlus className="text-brand-600" />}
      title="Invite housekeeping staff"
      description="When this person signs up with the e-mail below, their account becomes a staff account for your hostel."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={invite.isPending} onClick={() => { setTouched(true); if (!errors.email && !errors.name) invite.mutate(undefined); }}>
            Create invitation
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name" required error={touched ? errors.name : null}>
          {(id, d) => <Input id={id} aria-describedby={d} value={name} invalid={touched && !!errors.name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="E-mail" required error={touched ? errors.email : null}>
          {(id, d) => <Input id={id} aria-describedby={d} type="email" value={email} invalid={touched && !!errors.email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <ShiftAndBlock shift={shift} setShift={setShift} block={block} setBlock={setBlock} />
        <InlineAlert tone="neutral">
          HostelSync doesn’t send the e-mail for you. Share the sign-up link ({window.location.origin}/sign-up) with them and ask them to
          register with exactly this address.
        </InlineAlert>
      </div>
    </Dialog>
  );
}

export function PromoteStaffDialog({ user, onClose }: { user: Profile | null; onClose: () => void }) {
  const [shift, setShift] = useState<StaffShift>('morning');
  const [block, setBlock] = useState('');
  useEffect(() => {
    if (user) {
      setShift('morning');
      setBlock('');
    }
  }, [user]);
  const promote = useAction(() => staffService.promote(user!.id, shift, block || null), {
    success: 'Account converted to staff',
    invalidate: staffKeys,
    onSuccess: onClose,
  });
  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      icon={<UserCog className="text-ink-2" />}
      title={`Convert ${user?.full_name ?? ''} to staff`}
      description="They lose resident access and gain the housekeeping staff workspace."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={promote.isPending} onClick={() => promote.mutate(undefined)}>
            Convert to staff
          </Button>
        </>
      }
    >
      <ShiftAndBlock shift={shift} setShift={setShift} block={block} setBlock={setBlock} />
    </Dialog>
  );
}

export function EditStaffDialog({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
  const [shift, setShift] = useState<StaffShift>('morning');
  const [block, setBlock] = useState('');
  const [status, setStatus] = useState<EmploymentStatus>('active');
  useEffect(() => {
    if (member?.staff) {
      setShift(member.staff.shift);
      setBlock(member.staff.assigned_block_id ?? '');
      setStatus(member.staff.employment_status);
    }
  }, [member]);
  const save = useAction(
    () => staffService.updateStaffProfile(member!.staff!.id, { shift, assigned_block_id: block || null, employment_status: status }),
    { success: 'Staff details updated', invalidate: staffKeys, onSuccess: onClose },
  );
  return (
    <Dialog
      open={!!member}
      onClose={onClose}
      title={`Edit ${member?.full_name ?? ''}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={!member?.staff} onClick={() => save.mutate(undefined)}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ShiftAndBlock shift={shift} setShift={setShift} block={block} setBlock={setBlock} />
        <Field label="Employment status" hint="Only active staff can be assigned new tasks.">
          {(id, d) => (
            <Select id={id} aria-describedby={d} value={status} onChange={(e) => setStatus(e.target.value as EmploymentStatus)}>
              {(Object.keys(EMPLOYMENT) as EmploymentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {EMPLOYMENT[s].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}
