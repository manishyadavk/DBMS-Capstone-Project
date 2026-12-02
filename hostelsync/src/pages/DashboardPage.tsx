import { useCurrentUser } from '../context/AuthContext';
import { ResidentDashboard } from './dashboards/ResidentDashboard';
import { WardenDashboard } from './dashboards/WardenDashboard';
import { StaffDashboard } from './dashboards/StaffDashboard';

export default function DashboardPage() {
  const { role } = useCurrentUser();
  if (role === 'warden') return <WardenDashboard />;
  if (role === 'staff') return <StaffDashboard />;
  return <ResidentDashboard />;
}
