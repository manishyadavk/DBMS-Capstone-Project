import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { Spinner } from './components/ui/States';
import { isSupabaseConfigured } from './lib/supabase';
import type { Role } from './lib/types';
import { SignInPage } from './pages/auth/SignInPage';
import { SignUpPage } from './pages/auth/SignUpPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/auth/PasswordPages';
import { SetupRequiredPage, AccountProblemPage, NotFoundPage } from './pages/SystemPages';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CleaningPage = lazy(() => import('./pages/CleaningPage'));
const ComplaintsPage = lazy(() => import('./pages/ComplaintsPage'));
const RoomsPage = lazy(() => import('./pages/RoomsPage'));
const ResidentsPage = lazy(() => import('./pages/ResidentsPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const NoticesPage = lazy(() => import('./pages/NoticesPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => {
        const msg = error instanceof Error ? error.message : '';
        if (/permission|JWT|not found/i.test(msg)) return false;
        return count < 2;
      },
      refetchOnWindowFocus: true,
    },
  },
});

function FullScreenLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas">
      <Spinner label="Loading HostelSync…" />
    </div>
  );
}

/** Only signed-in users with a valid, active profile get past this. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { status, profile, profileError, recovering } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'signed-out') return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />;
  if (recovering) return <Navigate to="/reset-password" replace />;
  if (profileError || !profile) return <AccountProblemPage reason="missing" message={profileError} />;
  if (profile.account_status === 'suspended') return <AccountProblemPage reason="suspended" />;
  return <>{children}</>;
}

/** Signed-in users are sent away from sign-in/sign-up pages. */
function PublicOnly({ children }: { children: ReactNode }) {
  const { status, recovering } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'signed-in' && !recovering) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from.startsWith('/') ? from : '/'} replace />;
  }
  return <>{children}</>;
}

/** UI-level role gate. Real enforcement happens in Postgres RLS. */
function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useAuth();
  if (!profile || !roles.includes(profile.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<PublicOnly><SignInPage /></PublicOnly>} />
      <Route path="/admin" element={<Navigate to="/sign-in?portal=admin" replace />} />
      <Route path="/staff-login" element={<Navigate to="/sign-in?portal=staff" replace />} />
      <Route path="/sign-up" element={<PublicOnly><SignUpPage /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Lazy><DashboardPage /></Lazy>} />
        <Route path="cleaning" element={<Lazy><CleaningPage /></Lazy>} />
        <Route path="complaints" element={<Lazy><ComplaintsPage /></Lazy>} />
        <Route path="notices" element={<Lazy><NoticesPage /></Lazy>} />
        <Route path="notifications" element={<Lazy><NotificationsPage /></Lazy>} />
        <Route path="profile" element={<Lazy><ProfilePage /></Lazy>} />
        <Route path="rooms" element={<RequireRole roles={['warden']}><Lazy><RoomsPage /></Lazy></RequireRole>} />
        <Route path="residents" element={<RequireRole roles={['warden']}><Lazy><ResidentsPage /></Lazy></RequireRole>} />
        <Route path="staff" element={<RequireRole roles={['warden']}><Lazy><StaffPage /></Lazy></RequireRole>} />
        <Route path="reports" element={<RequireRole roles={['warden']}><Lazy><ReportsPage /></Lazy></RequireRole>} />
        <Route path="audit" element={<RequireRole roles={['warden']}><Lazy><AuditLogPage /></Lazy></RequireRole>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Spinner className="py-24" />}>{children}</Suspense>;
}

export default function App() {
  if (!isSupabaseConfigured) return <SetupRequiredPage />;
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
