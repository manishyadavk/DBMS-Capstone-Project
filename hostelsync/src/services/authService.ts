import { supabase, setRememberSession } from '../lib/supabase';
import type { SignupHostel } from '../lib/types';
import { check, unwrap } from './client';

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
  rollNumber: string;
  hostelId: string;
  block: string;
  roomNumber: string;
  phone: string;
}

const appUrl = () => window.location.origin;

export const authService = {
  async signIn(email: string, password: string, remember: boolean) {
    setRememberSession(remember);
    const res = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (res.error) throw res.error;
    return res.data;
  },

  /**
   * Creates the auth user. The database trigger creates the profile and
   * always assigns the "resident" role unless a warden invited this e-mail
   * as staff — the role is never taken from this request.
   */
  async signUp(input: SignUpInput) {
    const res = await supabase.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        emailRedirectTo: `${appUrl()}/sign-in`,
        data: {
          full_name: input.fullName.trim(),
          roll_number: input.rollNumber.trim(),
          hostel_id: input.hostelId,
          requested_block: input.block.trim(),
          requested_room: input.roomNumber.trim().toUpperCase(),
          phone: input.phone.trim(),
        },
      },
    });
    if (res.error) throw res.error;
    // Supabase returns a user with no identities when the e-mail is already registered
    // and confirmation is enabled (to avoid account enumeration).
    const existing = res.data.user && res.data.user.identities?.length === 0;
    return { needsConfirmation: !res.data.session, alreadyRegistered: Boolean(existing) };
  },

  async sendPasswordReset(email: string) {
    check(
      await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${appUrl()}/reset-password`,
      }),
    );
  },

  async updatePassword(password: string) {
    check(await supabase.auth.updateUser({ password }));
  },

  async signOut() {
    // "local" clears this device's session even if the network call fails.
    await supabase.auth.signOut({ scope: 'local' });
  },

  async listSignupHostels(): Promise<SignupHostel[]> {
    return unwrap<SignupHostel[]>(await supabase.rpc('list_signup_hostels'));
  },
};
