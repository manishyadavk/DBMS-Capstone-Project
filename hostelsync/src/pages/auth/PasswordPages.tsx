import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, MailCheck } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { PasswordInput, PasswordStrengthMeter } from './PasswordInput';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { InlineAlert, Spinner } from '../../components/ui/States';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/errors';
import { isEmail, passwordError } from '../../lib/validation';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isEmail(email)) {
      setError('Enter a valid e-mail address.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authService.sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter your account e-mail and we’ll send you a secure reset link."
      footer={
        <Link to="/sign-in" className="font-medium text-brand-600 hover:text-brand-700">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <InlineAlert tone="success" icon={<MailCheck />} title="Check your e-mail">
          If an account exists for <strong>{email.trim().toLowerCase()}</strong>, a reset link is on its way. The link
          expires after one hour.
        </InlineAlert>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && (
            <InlineAlert tone="danger" icon={<AlertCircle />}>
              {formError}
            </InlineAlert>
          )}
          <Field label="E-mail" error={error}>
            {(id, d) => (
              <Input id={id} aria-describedby={d} type="email" autoComplete="email" value={email} invalid={!!error}
                onChange={(e) => setEmail(e.target.value)} className="h-10" />
            )}
          </Field>
          <Button type="submit" variant="primary" size="lg" block loading={loading}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { status, session, clearRecovering, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [waited, setWaited] = useState(false);

  // The reset link signs the user in with a temporary recovery session.
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    const pw = passwordError(password);
    if (pw) next.password = pw;
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      await authService.updatePassword(password);
      clearRecovering();
      await signOut();
      navigate('/sign-in', { replace: true, state: { notice: 'Password updated. Sign in with your new password.' } });
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (!session && (status === 'loading' || !waited)) {
    return (
      <AuthLayout title="Reset your password">
        <Spinner label="Verifying your reset link…" className="py-8" />
      </AuthLayout>
    );
  }

  if (!session) {
    return (
      <AuthLayout title="Link expired or invalid" description="Password reset links can only be used once and expire after an hour.">
        <Button variant="primary" size="lg" block onClick={() => navigate('/forgot-password')}>
          Request a new link
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" description={`For ${session.user.email}`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <InlineAlert tone="danger" icon={<AlertCircle />}>
            {formError}
          </InlineAlert>
        )}
        <Field label="New password" error={errors.password}>
          {(id, d) => (
            <>
              <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={password}
                invalid={!!errors.password} onChange={(e) => setPassword(e.target.value)} />
              <PasswordStrengthMeter password={password} />
            </>
          )}
        </Field>
        <Field label="Confirm new password" error={errors.confirm}>
          {(id, d) => (
            <PasswordInput id={id} aria-describedby={d} autoComplete="new-password" value={confirm}
              invalid={!!errors.confirm} onChange={(e) => setConfirm(e.target.value)} />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={loading}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
