import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, LogOut, Menu as MenuIcon, UserRound, X } from 'lucide-react';
import { useAuth, useCurrentUser } from '../../context/AuthContext';
import { useNotifications, useTasks } from '../../hooks/queries';
import { useRealtime } from '../../hooks/useRealtime';
import { Logo } from '../brand/Logo';
import { Avatar } from '../ui/Misc';
import { IconButton } from '../ui/Button';
import { Menu } from '../ui/Menu';
import { NotificationPopover } from './NotificationPopover';
import { NAV, type NavItem } from './nav';
import { ROLE_LABEL } from '../../lib/constants';
import { cn } from '../../lib/format';

function useNavBadges() {
  const { role } = useCurrentUser();
  const notifications = useNotifications();
  const awaiting = useTasks({ statuses: ['awaiting_verification'] }, role === 'resident');
  const disputed = useTasks({ statuses: ['disputed'] }, role === 'warden');
  return {
    notifications: notifications.data?.filter((n) => !n.read_at).length ?? 0,
    verification: awaiting.data?.length ?? 0,
    disputes: disputed.data?.length ?? 0,
  };
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { profile, hostel, role } = useCurrentUser();
  const badges = useNavBadges();
  const sections = NAV[role];

  const renderItem = (item: NavItem) => {
    const count = item.badge ? badges[item.badge] : 0;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium transition-colors',
            isActive ? 'bg-surface text-ink shadow-xs ring-1 ring-line' : 'text-ink-2 hover:bg-muted/70 hover:text-ink',
          )
        }
      >
        {({ isActive }) => (
          <>
            <item.icon className={cn('size-[17px] shrink-0', isActive ? 'text-brand-600' : 'text-ink-3 group-hover:text-ink-2')} />
            <span className="flex-1 truncate">{item.label}</span>
            {count > 0 && (
              <span
                className={cn(
                  'tabular min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5',
                  item.badge === 'disputes' ? 'bg-danger-600 text-white' : item.badge === 'verification' ? 'bg-warning-600 text-white' : 'bg-ink text-white',
                )}
              >
                {count > 99 ? '99+' : count}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Logo subtitle={hostel ? hostel.hostel_name : undefined} />
      </div>
      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Main">
        {sections.map((s, i) => (
          <div key={i}>
            {s.title && <p className="mb-1.5 px-2.5 text-[11.5px] font-medium uppercase tracking-wider text-ink-4">{s.title}</p>}
            <div className="space-y-0.5">{s.items.map(renderItem)}</div>
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <NavLink
          to="/profile"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn('flex items-center gap-2.5 rounded-md p-2 transition-colors hover:bg-muted/70', isActive && 'bg-surface ring-1 ring-line')
          }
        >
          <Avatar name={profile.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{profile.full_name}</p>
            <p className="truncate text-[12px] text-ink-3">{ROLE_LABEL[role]}</p>
          </div>
        </NavLink>
      </div>
    </div>
  );
}

export function AppShell() {
  const { profile, role } = useCurrentUser();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  useRealtime(profile.id);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const title = useMemo(() => {
    for (const s of NAV[role]) for (const i of s.items) if (i.to !== '/' && location.pathname.startsWith(i.to)) return i.label;
    if (location.pathname.startsWith('/profile')) return 'Profile';
    return NAV[role][0].items[0].label;
  }, [location.pathname, role]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/sign-in', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] border-r border-line bg-subtle/70 backdrop-blur lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-ink/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)} />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 32, stiffness: 340 }}
              className="absolute inset-y-0 left-0 w-[272px] bg-canvas shadow-lg"
            >
              <IconButton label="Close menu" className="absolute right-2 top-2.5" onClick={() => setMobileOpen(false)}>
                <X />
              </IconButton>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-canvas/85 px-3 backdrop-blur sm:px-5">
          <IconButton label="Open menu" className="lg:hidden" onClick={() => setMobileOpen(true)}>
            <MenuIcon />
          </IconButton>
          <p className="truncate text-[14px] font-medium text-ink-2">{title}</p>
          <div className="ml-auto flex items-center gap-1">
            <NotificationPopover
              trigger={(unread, toggle, open) => (
                <IconButton label={`Notifications${unread ? ` (${unread} unread)` : ''}`} onClick={toggle} className={cn('relative', open && 'bg-subtle text-ink')}>
                  <Bell />
                  {unread > 0 && (
                    <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-danger-600 ring-2 ring-canvas" />
                  )}
                </IconButton>
              )}
            />
            <Menu
              width="w-60"
              header={
                <div>
                  <p className="truncate text-[13px] font-medium">{profile.full_name}</p>
                  <p className="truncate text-[12px] text-ink-3">{profile.email}</p>
                </div>
              }
              items={[
                { label: 'Profile & account', icon: <UserRound />, onSelect: () => navigate('/profile') },
                'divider',
                { label: 'Sign out', icon: <LogOut />, onSelect: handleSignOut, danger: true },
              ]}
              trigger={({ toggle }) => (
                <button type="button" onClick={toggle} className="ml-1 rounded-full" aria-label="Account menu">
                  <Avatar name={profile.full_name} size="md" />
                </button>
              )}
            />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1240px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
