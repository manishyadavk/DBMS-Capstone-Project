import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AlertCircle, GraduationCap, ShieldCheck, Sparkles } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Button } from '../../components/ui/Button';
import { Checkbox, Field, Input } from '../../components/ui/Field';
import { InlineAlert } from '../../components/ui/States';
import { PasswordInput } from './PasswordInput';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/errors';
import { isEmail } from '../../lib/validation';
import { PORTALS, isPortalKey, type PortalKey } from '../../lib/portals';
import { cn } from '../../lib/format';

const PORTAL_ICONS: Record<PortalKey, typeof GraduationCap> = {
  resident: GraduationCap,
  staff: Sparkles,
  admin: ShieldCheck,
};
const LAST_PORTAL = 'hostelsync.last-portal';

function initialPortal(param: string | null): PortalKey {
  if (isPortalKey(param)) return param;
  try {
    const saved = localStorage.getItem(LAST_PORTAL);
    if (isPortalKey(saved)) return saved;
  } catch {
    /* ignore */
  }
  return 'resident';
}

export function SignInPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const { expectPortal, portalError, clearPortalError } = useAuth();

  const [portal, setPortal] = useState<PortalKey>(() => initialPortal(params.get('portal')));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // A wrong-portal rejection arrives asynchronously from the auth context.
  useEffect(() => {
    if (portalError) {
      setFormError(portalError);
      setLoading(false);
      clearPortalError();
    }
  }, [portalError, clearPortalError]);

  const choosePortal = (key: PortalKey) => {
    setPortal(key);
    setFormError(null);
    setErrors({});
    const next = new URLSearchParams(params);
    next.set('portal', key);
    setParams(next, { replace: true, state: location.state });
    try {
      localStorage.setItem(LAST_PORTAL, key);
    } catch {
      /* ignore */
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isEmail(email)) next.email = 'Enter a valid e-mail address.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setLoading(true);
    // The auth context checks the account's role against this portal and
    // signs the user out again if it doesn't match. On success the router
    // redirects away from this page.
    expectPortal(PORTALS[portal].role);
    try {
      await authService.signIn(email, password, remember);
    } catch (err) {
      expectPortal(null);
      setFormError(errorMessage(err));
      setLoading(false);
    }
  };

  const current = PORTALS[portal];

  return (
    <AuthLayout
      title={current.title}
      description={current.description}
      footer={
        portal === 'resident' ? (
          <>
            New resident?{' '}
            <Link to="/sign-up" className="font-medium text-brand-600 hover:text-brand-700">
              Create an account
            </Link>
          </>
        ) : undefined
      }
    >
      <div role="tablist" aria-label="Choose how you sign in" className="mb-6 grid grid-cols-3 gap-1 rounded-lg border border-line bg-subtle p-1">
        {(Object.keys(PORTALS) as PortalKey[]).map((key) => {
          const Icon = PORTAL_ICONS[key];
          const active = key === portal;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => choosePortal(key)}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors',
                active ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-ink-3 hover:text-ink-2',
              )}
            >
              <Icon className={cn('size-4', active ? 'text-brand-600' : 'text-ink-4')} />
              {PORTALS[key].label}
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} noValidate className="space-y-4">
        {notice && <InlineAlert tone="success">{notice}</InlineAlert>}
        {formError && (
          <InlineAlert tone="danger" icon={<AlertCircle />}>
            {formError}
          </InlineAlert>
        )}
        <Field label="E-mail" error={errors.email}>
          {(id, d) => (
            <Input
              id={id}
              aria-describedby={d}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder={portal === 'admin' ? 'warden@university.edu' : 'you@university.edu'}
              value={email}
              invalid={!!errors.email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10"
            />
          )}
        </Field>
        <Field
          label="Password"
          error={errors.password}
          labelAction={
            <Link to="/forgot-password" className="text-[13px] font-medium text-brand-600 hover:text-brand-700">
              Forgot password?
            </Link>
          }
        >
          {(id, d) => (
            <PasswordInput
              id={id}
              aria-describedby={d}
              autoComplete="current-password"
              value={password}
              invalid={!!errors.password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Checkbox label="Keep me signed in on this device" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <Button type="submit" variant="primary" size="lg" block loading={loading}>
          {portal === 'admin' ? 'Sign in as admin' : portal === 'staff' ? 'Sign in as staff' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-6 rounded-lg border border-line bg-subtle px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-3">
        {portal === 'admin'
          ? 'Admin (warden) accounts are created by your hostel administration. They can’t be registered from this page.'
          : portal === 'staff'
            ? 'Staff accounts are created when your warden invites you. Sign up once with the invited e-mail, then sign in here.'
            : 'Residents register with their own e-mail. Your warden confirms your room after you sign up.'}
        {portal === 'staff' && (
          <>
            {' '}
            <Link to="/sign-up" className="font-medium text-brand-600 hover:text-brand-700">
              Sign up with your invitation
            </Link>
          </>
        )}
      </p>
    </AuthLayout>
  );
}
