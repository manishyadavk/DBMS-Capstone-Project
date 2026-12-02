import { useEffect, useState } from 'react';
import { KeyRound, LogOut, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../context/AuthContext';
import { useMyAllocations } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { PageHeader, Avatar } from '../components/ui/Misc';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader, DetailRow } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Field, Input } from '../components/ui/Field';
import { PasswordInput, PasswordStrengthMeter } from './auth/PasswordInput';
import { profileService } from '../services/profileService';
import { authService } from '../services/authService';
import { ROLE_LABEL } from '../lib/constants';
import { formatDate } from '../lib/format';
import { isPhone, passwordError } from '../lib/validation';

export default function ProfilePage() {
  const { profile, hostel, role } = useCurrentUser();
  const { refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const allocations = useMyAllocations();
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [roll, setRoll] = useState(profile.roll_number ?? '');
  const [requested, setRequested] = useState(profile.requested_room ?? '');
  const [touched, setTouched] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwTouched, setPwTouched] = useState(false);

  useEffect(() => {
    setName(profile.full_name);
    setPhone(profile.phone ?? '');
    setRoll(profile.roll_number ?? '');
    setRequested(profile.requested_room ?? '');
  }, [profile]);

  const errors = {
    name: name.trim().length < 2 ? 'Enter your name.' : null,
    phone: phone && !isPhone(phone) ? 'Enter a valid phone number.' : null,
  };
  const save = useAction(
    () =>
      profileService.updateOwnProfile(profile.id, {
        full_name: name.trim(),
        phone: phone.trim() || null,
        ...(role === 'resident' ? { roll_number: roll.trim() || null } : {}),
        ...(role === 'resident' && !profile.room_id ? { requested_room: requested.trim().toUpperCase() || null } : {}),
      }),
    { success: 'Profile saved', invalidate: [['directory']], onSuccess: () => refreshProfile() },
  );

  const pwErr = passwordError(pw);
  const changePw = useAction(() => authService.updatePassword(pw), {
    success: 'Password changed',
    onSuccess: () => {
      setPw('');
      setPw2('');
      setPwTouched(false);
    },
  });

  return (
    <>
      <PageHeader title="Profile & account" description="Your personal details and sign-in settings." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Personal details" />
          <CardBody>
            <div className="mb-5 flex items-center gap-3">
              <Avatar name={profile.full_name} size="lg" />
              <div>
                <p className="text-[15px] font-semibold">{profile.full_name}</p>
                <p className="text-[13px] text-ink-3">{profile.email}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required error={touched ? errors.name : null}>
                {(id, d) => <Input id={id} aria-describedby={d} value={name} invalid={touched && !!errors.name} onChange={(e) => setName(e.target.value)} />}
              </Field>
              <Field label="Phone" error={touched ? errors.phone : null}>
                {(id, d) => <Input id={id} aria-describedby={d} type="tel" value={phone} invalid={touched && !!errors.phone} onChange={(e) => setPhone(e.target.value)} />}
              </Field>
              {role === 'resident' && (
                <>
                  <Field label="Roll number">{(id) => <Input id={id} value={roll} onChange={(e) => setRoll(e.target.value)} />}</Field>
                  <Field label="Requested room" hint={profile.room_id ? 'Locked after allocation.' : 'Shown to the warden when allocating.'}>
                    {(id, d) => <Input id={id} aria-describedby={d} value={requested} disabled={!!profile.room_id} onChange={(e) => setRequested(e.target.value)} />}
                  </Field>
                </>
              )}
              <Field label="E-mail" hint="Contact your warden to change your sign-in e-mail.">
                {(id, d) => <Input id={id} aria-describedby={d} value={profile.email} disabled />}
              </Field>
            </div>
            <div className="mt-5 flex justify-end">
              <Button variant="primary" icon={<Save />} loading={save.isPending} onClick={() => { setTouched(true); if (!errors.name && !errors.phone) save.mutate(undefined); }}>
                Save changes
              </Button>
            </div>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Account" />
            <CardBody className="py-2">
              <dl className="divide-y divide-line">
                <DetailRow label="Role">
                  <Badge tone="brand">{ROLE_LABEL[role]}</Badge>
                </DetailRow>
                <DetailRow label="Hostel">{hostel?.hostel_name ?? 'Not linked'}</DetailRow>
                <DetailRow label="Member since">{formatDate(profile.created_at)}</DetailRow>
              </dl>
              <p className="mb-2 mt-1 text-[12px] text-ink-3">Roles are assigned by hostel administration and can’t be changed here.</p>
            </CardBody>
          </Card>
          {role === 'resident' && (allocations.data ?? []).length > 0 && (
            <Card>
              <CardHeader title="Room history" />
              <CardBody className="py-2">
                <dl className="divide-y divide-line">
                  {(allocations.data ?? []).map((a) => (
                    <DetailRow key={a.id} label={a.room?.room_number ?? 'Room'}>
                      <span className="font-normal text-ink-3">
                        {formatDate(a.allocation_date)} – {a.vacating_date ? formatDate(a.vacating_date) : 'present'}
                      </span>
                    </DetailRow>
                  ))}
                </dl>
              </CardBody>
            </Card>
          )}
        </div>

        <Card className="lg:col-span-2">
          <CardHeader title="Change password" icon={<KeyRound />} />
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New password" error={pwTouched ? pwErr : null}>
                {(id, d) => (
                  <>
                    <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={pw} invalid={pwTouched && !!pwErr} onChange={(e) => setPw(e.target.value)} />
                    <PasswordStrengthMeter password={pw} />
                  </>
                )}
              </Field>
              <Field label="Confirm new password" error={pwTouched && pw2 !== pw ? 'Passwords do not match.' : null}>
                {(id, d) => <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={pw2} invalid={pwTouched && pw2 !== pw} onChange={(e) => setPw2(e.target.value)} />}
              </Field>
            </div>
            <div className="mt-4 flex justify-end">
              <Button loading={changePw.isPending} onClick={() => { setPwTouched(true); if (!pwErr && pw === pw2) changePw.mutate(undefined); }}>
                Update password
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Session" />
          <CardBody>
            <p className="mb-3 text-[13px] text-ink-3">Sign out of HostelSync on this device.</p>
            <Button variant="danger-ghost" icon={<LogOut />} onClick={async () => { await signOut(); navigate('/sign-in', { replace: true }); }}>
              Sign out
            </Button>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
