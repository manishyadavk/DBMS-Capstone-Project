import { supabase } from '../lib/supabase';
import type { EmploymentStatus, Profile, StaffInvitation, StaffProfile, StaffShift } from '../lib/types';
import { check, unwrap } from './client';

export interface StaffMember extends Profile {
  staff: StaffProfile | null;
}

export const staffService = {
  /** Warden: staff accounts with their staff profile. */
  async listStaff(hostelId: string): Promise<StaffMember[]> {
    const [profiles, staffProfiles] = await Promise.all([
      supabase.from('profiles').select('*').eq('hostel_id', hostelId).eq('role', 'staff').order('full_name'),
      supabase.from('staff_profiles').select('*').eq('hostel_id', hostelId),
    ]);
    const people = unwrap<Profile[]>(profiles);
    const sp = unwrap<StaffProfile[]>(staffProfiles);
    return people.map((p) => ({ ...p, staff: sp.find((s) => s.user_id === p.id) ?? null }));
  },

  /** Staff: own staff profile. */
  async myStaffProfile(userId: string): Promise<StaffProfile | null> {
    return unwrap<StaffProfile | null>(
      await supabase.from('staff_profiles').select('*').eq('user_id', userId).maybeSingle(),
    );
  },

  async listInvitations(hostelId: string): Promise<StaffInvitation[]> {
    return unwrap<StaffInvitation[]>(
      await supabase
        .from('staff_invitations')
        .select('*')
        .eq('hostel_id', hostelId)
        .order('created_at', { ascending: false }),
    );
  },

  async invite(email: string, fullName: string, shift: StaffShift, blockId: string | null) {
    check(
      await supabase.rpc('invite_staff', {
        p_email: email.trim().toLowerCase(),
        p_full_name: fullName.trim(),
        p_shift: shift,
        p_block: blockId,
      }),
    );
  },

  async revokeInvitation(id: string) {
    check(await supabase.rpc('revoke_staff_invitation', { p_invitation: id }));
  },

  async promote(userId: string, shift: StaffShift, blockId: string | null) {
    check(await supabase.rpc('promote_to_staff', { p_user: userId, p_shift: shift, p_block: blockId }));
  },

  async updateStaffProfile(
    staffProfileId: string,
    patch: { shift?: StaffShift; assigned_block_id?: string | null; employment_status?: EmploymentStatus },
  ) {
    check(await supabase.from('staff_profiles').update(patch).eq('id', staffProfileId));
  },
};
