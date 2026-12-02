import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/format';

const control =
  'w-full rounded-md border bg-surface px-3 text-sm text-ink shadow-xs transition-colors placeholder:text-ink-4 ' +
  'focus:outline-none focus:ring-3 focus:ring-brand-100 focus:border-brand-500 disabled:bg-subtle disabled:text-ink-3';

function borderFor(invalid?: boolean) {
  return invalid ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-50' : 'border-line-strong';
}

interface FieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  labelAction?: ReactNode;
}

/** Label + control + hint/error with correct aria wiring. */
export function Field({ label, hint, error, required, className, children, labelAction }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-ink-2">
            <label htmlFor={id}>{label}</label>
            {required && (
              <span className="ml-0.5 text-danger-600" aria-hidden="true">
                *
              </span>
            )}
          </span>
          {labelAction}
        </div>
      )}
      {children(id, describedBy)}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[12.5px] text-danger-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[12.5px] text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(control, 'h-9', borderFor(invalid), className)}
        {...rest}
      />
    );
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, rows = 4, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(control, 'py-2 leading-relaxed resize-y min-h-[72px]', borderFor(invalid), className)}
      {...rest}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function Select({ className, invalid, children, ...rest }, ref) {
    return (
      <div className="relative">
        <select
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(control, 'h-9 appearance-none pr-8', borderFor(invalid), className)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      </div>
    );
  },
);

export function Checkbox({
  label,
  description,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 text-sm', className)}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-line-strong accent-brand-600"
        {...rest}
      />
      <span className="flex flex-col">
        <span className="text-ink-2">{label}</span>
        {description && <span className="text-[12.5px] text-ink-3">{description}</span>}
      </span>
    </label>
  );
}

/** Segmented selector used for small enumerations (priority, category). */
export function ChoiceGroup<T extends string>({
  value,
  onChange,
  options,
  columns = 3,
  name,
}: {
  value: T;
  onChange: (v: NoInfer<T>) => void;
  options: { value: NoInfer<T>; label: ReactNode; hint?: ReactNode }[];
  columns?: 2 | 3 | 4;
  name: string;
}) {
  const grid = { 2: 'grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[columns];
  return (
    <div role="radiogroup" className={cn('grid gap-2', grid)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <label
            key={o.value}
            className={cn(
              'flex cursor-pointer flex-col rounded-md border px-3 py-2 text-[13px] transition-colors',
              active ? 'border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-500' : 'border-line-strong text-ink-2 hover:bg-subtle',
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={active}
              onChange={() => onChange(o.value)}
            />
            <span className="font-medium">{o.label}</span>
            {o.hint && <span className="text-[12px] text-ink-3">{o.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}
