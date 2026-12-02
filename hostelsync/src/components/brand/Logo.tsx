import { cn } from '../../lib/format';

export function LogoMark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill={inverted ? '#ffffff' : '#0b5e55'} />
      <path
        d="M8 15.2 16 8.5l8 6.7V24a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-8.8Z"
        stroke={inverted ? '#0b5e55' : '#ffffff'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m12.6 17.8 2.4 2.4 4.6-4.8"
        stroke={inverted ? '#138a7c' : '#7fe0cf'}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className, inverted, subtitle }: { className?: string; inverted?: boolean; subtitle?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark inverted={inverted} />
      <div className="flex flex-col leading-none">
        <span className={cn('text-[15px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-ink')}>
          HostelSync
        </span>
        {subtitle && (
          <span className={cn('mt-1 text-[11.5px]', inverted ? 'text-white/60' : 'text-ink-3')}>{subtitle}</span>
        )}
      </div>
    </div>
  );
}
