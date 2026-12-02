import {
  Bell,
  BarChart3,
  BedDouble,
  ClipboardList,
  History,
  LayoutDashboard,
  Megaphone,
  Sparkles,
  Users,
  UserCog,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '../../lib/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: 'notifications' | 'verification' | 'disputes';
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const NAV: Record<Role, NavSection[]> = {
  resident: [
    {
      items: [
        { to: '/', label: 'Overview', icon: LayoutDashboard },
        { to: '/cleaning', label: 'Cleaning', icon: Sparkles, badge: 'verification' },
        { to: '/complaints', label: 'Complaints', icon: Wrench },
        { to: '/notices', label: 'Notices', icon: Megaphone },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
      ],
    },
  ],
  staff: [
    {
      items: [
        { to: '/', label: 'My tasks', icon: ClipboardList },
        { to: '/cleaning', label: 'Task history', icon: Sparkles },
        { to: '/complaints', label: 'Maintenance jobs', icon: Wrench },
        { to: '/notices', label: 'Notices', icon: Megaphone },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
      ],
    },
  ],
  warden: [
    {
      items: [
        { to: '/', label: 'Overview', icon: LayoutDashboard },
        { to: '/cleaning', label: 'Cleaning', icon: Sparkles, badge: 'disputes' },
        { to: '/complaints', label: 'Complaints', icon: Wrench },
      ],
    },
    {
      title: 'Hostel',
      items: [
        { to: '/rooms', label: 'Rooms', icon: BedDouble },
        { to: '/residents', label: 'Residents', icon: Users },
        { to: '/staff', label: 'Staff', icon: UserCog },
        { to: '/notices', label: 'Notices', icon: Megaphone },
      ],
    },
    {
      title: 'Insights',
      items: [
        { to: '/reports', label: 'Reports', icon: BarChart3 },
        { to: '/audit', label: 'Audit log', icon: History },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
      ],
    },
  ],
};
