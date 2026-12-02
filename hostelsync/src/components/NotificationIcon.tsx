import { AlertTriangle, CheckCircle2, Info, Siren } from 'lucide-react';
import type { NotificationType } from '../lib/types';
import { cn } from '../lib/format';

export function NotificationIcon({ type }: { type: NotificationType }) {
  const map = {
    info: { icon: Info, cls: 'bg-info-50 text-info-600' },
    success: { icon: CheckCircle2, cls: 'bg-success-50 text-success-600' },
    warning: { icon: AlertTriangle, cls: 'bg-warning-50 text-warning-600' },
    urgent: { icon: Siren, cls: 'bg-danger-50 text-danger-600' },
  }[type];
  const Icon = map.icon;
  return (
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', map.cls)}>
      <Icon className="size-4" />
    </span>
  );
}
