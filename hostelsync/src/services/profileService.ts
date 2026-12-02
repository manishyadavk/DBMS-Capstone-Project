import { supabase } from '../lib/supabase';
import type { AccountStatus, DirectoryEntry, Hostel, Profile } from '../lib/types';
import { check, unwrap } from './client';

export const profileService = {
  async getProfile(id: string): Promise<Profile | null> {
    return unwrap<Profile | null>(await supabase.from('profiles').select('*').eq('id', id).maybeSingle());
  },

  async updateOwnProfile(
    id: string,
    patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'roll_number' | 'requested_room' | 'requested_block'>>,
  ): Promise<Profile> {
    return unwrap<Profile>(await supabase.from('profiles').update(patch).eq('id', id).select('*').single());
  },

  async getHostel(id: string): Promise<Hostel | null> {
    return unwrap<Hostel | null>(await supabase.from('hostels').select('*').eq('id', id).maybeSingle());
  },

  /** Names of wardens & staff (and, for wardens, residents) in the caller's hostel. */
  async getDirectory(): Promise<DirectoryEntry[]> {
    return unwrap<DirectoryEntry[]>(await supabase.rpc('get_hostel_directory'));
  },

  /** Warden only (RLS): every resident profile in the hostel. */
  async listResidents(hostelId: string): Promise<Profile[]> {
    return unwrap<Profile[]>(
      await supabase.from('profiles').select('*').eq('hostel_id', hostelId).eq('role', 'resident').order('full_name'),
    );
  },

  async setAccountStatus(userId: string, status: AccountStatus) {
    check(await supabase.rpc('set_account_status', { p_user: userId, p_status: status }));
  },
};
