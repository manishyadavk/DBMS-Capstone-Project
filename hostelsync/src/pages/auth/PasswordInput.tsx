import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '../../components/ui/Field';
import { cn } from '../../lib/format';
import { passwordStrength } from '../../lib/validation';

export function PasswordInput({ invalid, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...rest} type={visible ? 'text' : 'password'} invalid={invalid} className={cn('h-10 pr-10', className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded text-ink-3 hover:bg-subtle hover:text-ink"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const s = passwordStrength(password);
  const colors = ['bg-danger-600', 'bg-danger-600', 'bg-warning-600', 'bg-success-600', 'bg-success-600'];
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn('h-1 flex-1 rounded-full', i < s.score ? colors[s.score] : 'bg-muted')} />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        <span className="font-medium text-ink-2">{s.label}</span>
        {s.checks
          .filter((c) => !c.ok)
          .map((c) => (
            <span key={c.label} className="text-ink-3">
              · {c.label}
            </span>
          ))}
      </div>
    </div>
  );
}
