import type { Role } from './types';

export type PortalKey = 'resident' | 'staff' | 'admin';

/** Login portals shown on the sign-in page and the role each one accepts. */
export const PORTALS: Record<PortalKey, { role: Role; label: string; title: string; description: string }> = {
  resident: {
    role: 'resident',
    label: 'Resident',
    title: 'Resident sign in',
    description: 'View your room, verify cleaning and track complaints.',
  },
  staff: {
    role: 'staff',
    label: 'Staff',
    title: 'Staff sign in',
    description: 'See your assigned rooms, checklists and maintenance jobs.',
  },
  admin: {
    role: 'warden',
    label: 'Admin',
    title: 'Admin sign in',
    description: 'Warden console for rooms, cleaning, complaints, staff and reports.',
  },
};

export const ROLE_PORTAL: Record<Role, { key: PortalKey; label: string; accountLabel: string }> = {
  resident: { key: 'resident', label: 'Resident', accountLabel: 'a resident' },
  staff: { key: 'staff', label: 'Staff', accountLabel: 'a staff' },
  warden: { key: 'admin', label: 'Admin', accountLabel: 'an admin (warden)' },
};

export function isPortalKey(v: string | null): v is PortalKey {
  return v === 'resident' || v === 'staff' || v === 'admin';
}
