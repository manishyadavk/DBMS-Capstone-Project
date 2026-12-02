import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Hostel, Profile, Role } from '../lib/types';
import { ROLE_PORTAL } from '../lib/portals';
import { profileService } from '../services/profileService';
import { authService } from '../services/authService';

type AuthStatus = 'loading' | 'signed-out' | 'signed-in';

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  hostel: Hostel | null;
  profileError: string | null;
  /** Set when the user arrived through a password-recovery link. */
  recovering: boolean;
  clearRecovering: () => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Call right before signing in from a role-specific login portal. */
  expectPortal: (role: Role | null) => void;
  /** Set when an account signed in through the wrong portal (it is signed out again). */
  portalError: string | null;
  clearPortalError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hostel, setHostel] = useState<Hostel | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const loadedFor = useRef<string | null>(null);
  const expectedRole = useRef<Role | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    try {
      // The profile is created by a database trigger right after sign-up;
      // retry briefly in case we race it.
      let p: Profile | null = null;
      for (let i = 0; i < 3 && !p; i++) {
        p = await profileService.getProfile(userId);
        if (!p) await new Promise((r) => setTimeout(r, 600));
      }
      if (!p) {
        setProfileError('Your account profile could not be found. The database migration may not have been applied.');
        setProfile(null);
        return null;
      }
      setProfileError(null);
      setProfile(p);
      setHostel(p.hostel_id ? await profileService.getHostel(p.hostel_id) : null);
      return p;
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : 'Could not load your profile.');
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    const apply = async (next: Session | null) => {
      if (!active) return;
      setSession(next);
      if (!next) {
        loadedFor.current = null;
        setProfile(null);
        setHostel(null);
        setStatus('signed-out');
        queryClient.clear();
        return;
      }
      if (loadedFor.current !== next.user.id) {
        loadedFor.current = next.user.id;
        const p = await loadProfile(next.user.id);
        // Role-specific login portal: refuse accounts of a different role.
        const expected = expectedRole.current;
        expectedRole.current = null;
        if (expected && p && p.role !== expected) {
          await authService.signOut();
          if (!active) return;
          loadedFor.current = null;
          setSession(null);
          setProfile(null);
          setHostel(null);
          setPortalError(
            `This is ${ROLE_PORTAL[p.role].accountLabel} account. Please use the ${ROLE_PORTAL[p.role].label} login.`,
          );
          setStatus('signed-out');
          queryClient.clear();
          return;
        }
      }
      if (active) setStatus('signed-in');
    };

    supabase.auth.getSession().then(({ data }) => apply(data.session));

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // Defer to avoid running Supabase calls inside the auth callback lock.
      setTimeout(() => apply(next), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile, queryClient]);

  const refreshProfile = useCallback(async () => {
    if (session?.user.id) await loadProfile(session.user.id);
  }, [session?.user.id, loadProfile]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    loadedFor.current = null;
    setSession(null);
    setProfile(null);
    setHostel(null);
    setStatus('signed-out');
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      profile,
      hostel,
      profileError,
      recovering,
      clearRecovering: () => setRecovering(false),
      refreshProfile,
      signOut,
      expectPortal: (role) => {
        expectedRole.current = role;
      },
      portalError,
      clearPortalError: () => setPortalError(null),
    }),
    [status, session, profile, hostel, profileError, recovering, refreshProfile, signOut, portalError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** For screens rendered inside the protected shell — profile is guaranteed. */
export function useCurrentUser() {
  const { profile, hostel } = useAuth();
  if (!profile) throw new Error('useCurrentUser used outside an authenticated route');
  return { profile, hostel, role: profile.role, hostelId: profile.hostel_id };
}
