import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, MailCheck } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { PasswordInput, PasswordStrengthMeter } from './PasswordInput';
import { Button } from '../../components/ui/Button';
import { Checkbox, Field, Input, Select } from '../../components/ui/Field';
import { InlineAlert } from '../../components/ui/States';
import { authService, type SignUpInput } from '../../services/authService';
import { errorMessage } from '../../lib/errors';
import { isEmail, isPhone, isRoomNumber, passwordError } from '../../lib/validation';

type Form = SignUpInput & { confirm: string; terms: boolean };
type Errors = Partial<Record<keyof Form, string>>;

const empty: Form = {
  fullName: '',
  email: '',
  password: '',
  confirm: '',
  rollNumber: '',
  hostelId: '',
  block: '',
  roomNumber: '',
  phone: '',
  terms: false,
};

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.fullName.trim().length < 2) e.fullName = 'Enter your full name.';
  if (!isEmail(f.email)) e.email = 'Enter a valid e-mail address.';
  const pw = passwordError(f.password);
  if (pw) e.password = pw;
  if (!f.confirm) e.confirm = 'Re-enter your password.';
  else if (f.confirm !== f.password) e.confirm = 'Passwords do not match.';
  if (!/^[A-Za-z0-9/-]{3,40}$/.test(f.rollNumber.trim())) e.rollNumber = 'Enter your student roll number.';
  if (!f.hostelId) e.hostelId = 'Select your hostel.';
  if (!f.block.trim()) e.block = 'Select your block.';
  if (!isRoomNumber(f.roomNumber)) e.roomNumber = 'Use letters, numbers and dashes (e.g. A-101).';
  if (!isPhone(f.phone)) e.phone = 'Enter a valid phone number.';
  if (!f.terms) e.terms = 'You need to accept the terms to continue.';
  return e;
}

export function SignUpPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  const hostels = useQuery({ queryKey: ['signup-hostels'], queryFn: authService.listSignupHostels });
  const blocks = useMemo(() => hostels.data?.find((h) => h.id === form.hostelId)?.blocks ?? [], [hostels.data, form.hostelId]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    const next = { ...form, [key]: value };
    if (key === 'hostelId') next.block = '';
    setForm(next);
    if (submitted) setErrors(validate(next));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const v = validate(form);
    setErrors(v);
    setFormError(null);
    if (Object.keys(v).length) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setLoading(true);
    try {
      const res = await authService.signUp(form);
      if (res.alreadyRegistered) {
        setFormError('An account with this e-mail already exists. Try signing in or reset your password.');
      } else if (res.needsConfirmation) {
        setConfirmationSentTo(form.email.trim().toLowerCase());
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (confirmationSentTo) {
    return (
      <AuthLayout title="Check your inbox" description="One more step to activate your account.">
        <InlineAlert tone="success" icon={<MailCheck />} title="Confirmation e-mail sent">
          We sent a link to <strong>{confirmationSentTo}</strong>. Open it on this device to confirm your address,
          then sign in. Your warden will allocate your room after reviewing your registration.
        </InlineAlert>
        <Button className="mt-6" block size="lg" onClick={() => navigate('/sign-in')}>
          Back to sign in
        </Button>
      </AuthLayout>
    );
  }

  const noHostels = hostels.isSuccess && hostels.data.length === 0;

  return (
    <AuthLayout
      title="Create your resident account"
      description="Register to see your room, cleaning schedule, complaints and hostel notices."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/sign-in" className="font-medium text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <InlineAlert tone="danger" icon={<AlertCircle />}>
            {formError}
          </InlineAlert>
        )}
        {noHostels && (
          <InlineAlert tone="warning" title="No hostels are set up yet">
            Registration opens once your hostel administration has configured HostelSync.
          </InlineAlert>
        )}
        {hostels.isError && (
          <InlineAlert tone="danger">Couldn’t load the hostel list. {errorMessage(hostels.error)}</InlineAlert>
        )}

        <Field label="Full name" required error={errors.fullName}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} autoComplete="name" value={form.fullName} invalid={!!errors.fullName}
              onChange={(e) => set('fullName', e.target.value)} />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail" required error={errors.email}>
            {(id, d) => (
              <Input id={id} aria-describedby={d} type="email" autoComplete="email" inputMode="email" value={form.email}
                invalid={!!errors.email} onChange={(e) => set('email', e.target.value)} />
            )}
          </Field>
          <Field label="Phone" required error={errors.phone}>
            {(id, d) => (
              <Input id={id} aria-describedby={d} type="tel" autoComplete="tel" inputMode="tel" placeholder="+91 98765 43210"
                value={form.phone} invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />
            )}
          </Field>
        </div>
        <Field label="Student roll number" required error={errors.rollNumber}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} placeholder="e.g. 22CS1042" value={form.rollNumber}
              invalid={!!errors.rollNumber} onChange={(e) => set('rollNumber', e.target.value)} />
          )}
        </Field>
        <Field label="Hostel" required error={errors.hostelId}>
          {(id, d) => (
            <Select id={id} aria-describedby={d} value={form.hostelId} invalid={!!errors.hostelId}
              disabled={hostels.isLoading || noHostels} onChange={(e) => set('hostelId', e.target.value)}>
              <option value="">{hostels.isLoading ? 'Loading hostels…' : 'Select your hostel'}</option>
              {hostels.data?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hostel_name} ({h.hostel_code})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Block" required error={errors.block}>
            {(id, d) =>
              blocks.length ? (
                <Select id={id} aria-describedby={d} value={form.block} invalid={!!errors.block}
                  onChange={(e) => set('block', e.target.value)}>
                  <option value="">Select</option>
                  {blocks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input id={id} aria-describedby={d} placeholder="e.g. A" value={form.block} invalid={!!errors.block}
                  onChange={(e) => set('block', e.target.value)} />
              )
            }
          </Field>
          <Field label="Room number" required error={errors.roomNumber}>
            {(id, d) => (
              <Input id={id} aria-describedby={d} placeholder="A-101" value={form.roomNumber} invalid={!!errors.roomNumber}
                onChange={(e) => set('roomNumber', e.target.value)} />
            )}
          </Field>
        </div>
        <p className="-mt-1 text-[12.5px] text-ink-3">
          Your room is confirmed by the warden before it appears in your dashboard.
        </p>
        <Field label="Password" required error={errors.password}>
          {(id, d) => (
            <>
              <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={form.password}
                invalid={!!errors.password} onChange={(e) => set('password', e.target.value)} />
              <PasswordStrengthMeter password={form.password} />
            </>
          )}
        </Field>
        <Field label="Confirm password" required error={errors.confirm}>
          {(id, d) => (
            <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={form.confirm}
              invalid={!!errors.confirm} onChange={(e) => set('confirm', e.target.value)} />
          )}
        </Field>
        <div>
          <Checkbox
            checked={form.terms}
            onChange={(e) => set('terms', e.target.checked)}
            aria-invalid={!!errors.terms || undefined}
            label={
              <>
                I agree to the hostel’s <span className="font-medium text-ink">terms of residence</span> and consent to my
                details being shared with hostel administration.
              </>
            }
          />
          {errors.terms && <p className="mt-1 text-[12.5px] text-danger-600">{errors.terms}</p>}
        </div>
        <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={noHostels}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
