import { Link, useNavigate } from 'react-router-dom';
import { Ban, Compass, Database, UserX } from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';

export function SetupRequiredPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-lg rounded-xl border border-line bg-surface p-8 shadow-sm">
        <Logo />
        <div className="mt-6 flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-50 text-warning-600">
            <Database className="size-5" />
          </span>
          <div>
            <h1 className="text-[17px] font-semibold">Connect your Supabase project</h1>
            <p className="mt-1 text-[13.5px] text-ink-3">
              HostelSync needs a Supabase database. Create a <code className="rounded bg-subtle px-1">.env.local</code> file
              in the project root with:
            </p>
          </div>
        </div>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-ink p-4 text-[12.5px] leading-relaxed text-white/90">
{`VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key`}
        </pre>
        <p className="mt-4 text-[13px] text-ink-3">
          Then restart <code className="rounded bg-subtle px-1">npm run dev</code>. The README walks through creating the
          project, running the migration and creating the first warden.
        </p>
      </div>
    </div>
  );
}

export function AccountProblemPage({ reason, message }: { reason: 'missing' | 'suspended'; message?: string | null }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-xl border border-line bg-surface p-2 shadow-sm">
        <EmptyState
          icon={reason === 'suspended' ? <Ban /> : <UserX />}
          title={reason === 'suspended' ? 'Your account is suspended' : 'We couldn’t load your account'}
          description={
            reason === 'suspended'
              ? 'Access has been paused by your hostel warden. Please contact the warden office.'
              : (message ?? 'Please try again in a moment.')
          }
          action={
            <Button
              onClick={async () => {
                await signOut();
                navigate('/sign-in', { replace: true });
              }}
            >
              Sign out
            </Button>
          }
        />
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <EmptyState
      icon={<Compass />}
      title="Page not found"
      description="The page you’re looking for doesn’t exist or you don’t have access to it."
      action={
        <Link to="/">
          <Button variant="primary">Go to overview</Button>
        </Link>
      }
    />
  );
}
