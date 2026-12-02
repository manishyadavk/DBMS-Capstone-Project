import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react';
import { Logo } from '../../components/brand/Logo';

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh bg-surface">
      <div className="flex w-full flex-col lg:w-[52%] xl:w-[48%]">
        <header className="flex h-16 items-center px-6 sm:px-10">
          <Link to="/sign-in" aria-label="HostelSync home">
            <Logo />
          </Link>
        </header>
        <main className="flex flex-1 items-start justify-center px-6 pb-10 pt-6 sm:items-center sm:px-10 sm:pt-0">
          <div className="w-full max-w-[400px]">
            <h1 className="text-[24px] font-semibold leading-8 tracking-tight">{title}</h1>
            {description && <p className="mt-1.5 text-[14px] text-ink-3">{description}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-6 text-center text-[13.5px] text-ink-3">{footer}</div>}
          </div>
        </main>
        <footer className="px-6 pb-6 text-[12px] text-ink-4 sm:px-10">
          © {new Date().getFullYear()} HostelSync · Hostel operations platform
        </footer>
      </div>
      <BrandPanel />
    </div>
  );
}

const steps = [
  { icon: ClipboardCheck, title: 'Scheduled by the warden', text: 'Room, service type, time slot and staff member.' },
  { icon: Camera, title: 'Cleaned with photo evidence', text: 'Staff complete a checklist and attach after-photos.' },
  { icon: CheckCircle2, title: 'Verified by the resident', text: 'Confirm the result or dispute it with your own photos.' },
];

function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-brand-900 lg:flex lg:flex-1 lg:flex-col lg:justify-between">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />
      <div className="relative px-12 pt-16 xl:px-16">
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-brand-200/80">Cleaning accountability</p>
        <h2 className="mt-3 max-w-md text-[30px] font-semibold leading-[1.2] tracking-tight text-white">
          Every room cleaned, every claim verified.
        </h2>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">
          HostelSync connects residents, wardens and housekeeping staff in one workflow — from scheduling to
          sign-off, complaints to resolution.
        </p>
      </div>

      <div className="relative px-12 xl:px-16">
        <ol className="max-w-md space-y-0">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0">
              {i < steps.length - 1 && <span className="absolute left-[17px] top-10 h-[calc(100%-2.5rem)] w-px bg-white/15" />}
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-brand-200">
                <s.icon className="size-[18px]" />
              </span>
              <div className="pt-1">
                <p className="text-[14px] font-medium text-white">{s.title}</p>
                <p className="mt-0.5 text-[13px] text-white/55">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="relative grid grid-cols-2 gap-px border-t border-white/10 bg-white/10">
        <div className="flex items-start gap-3 bg-brand-900 px-12 py-6 xl:px-16">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-200" />
          <p className="text-[13px] text-white/60">Role-based access enforced in the database, not just the UI.</p>
        </div>
        <div className="flex items-start gap-3 bg-brand-900 px-8 py-6">
          <Wrench className="mt-0.5 size-4 shrink-0 text-brand-200" />
          <p className="text-[13px] text-white/60">Complaints tracked from submission to resolution.</p>
        </div>
      </div>
    </aside>
  );
}
