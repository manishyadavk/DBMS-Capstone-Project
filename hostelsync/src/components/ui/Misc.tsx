import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { cn, initials } from '../../lib/format';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Field, Textarea } from './Field';

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold leading-7 sm:text-[22px]">{title}</h1>
        {description && <p className="mt-0.5 text-[13.5px] text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Avatar({ name, size = 'md', className }: { name: string | null | undefined; size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  const s = { xs: 'size-5 text-[9px]', sm: 'size-7 text-[11px]', md: 'size-8 text-[12px]', lg: 'size-11 text-[15px]' }[size];
  // Stable muted hue per name
  const hue = Array.from(name ?? '').reduce((a, c) => a + c.charCodeAt(0), 0) % 6;
  const palette = [
    'bg-brand-100 text-brand-700',
    'bg-info-50 text-info-700',
    'bg-warning-50 text-warning-700',
    'bg-success-50 text-success-700',
    'bg-muted text-ink-2',
    'bg-danger-50 text-danger-700',
  ][hue];
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', s, palette, className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn('scrollbar-thin -mb-px flex gap-1 overflow-x-auto', className)} role="tablist">
      {items.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              'relative flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-medium transition-colors',
              active ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span
                className={cn(
                  'tabular rounded-full px-1.5 text-[11.5px] leading-[18px]',
                  active ? 'bg-ink text-white' : 'bg-subtle text-ink-3',
                )}
              >
                {t.count}
              </span>
            )}
            {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-ink" />}
          </button>
        );
      })}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-md border border-line-strong bg-surface pl-8 pr-8 text-sm shadow-xs placeholder:text-ink-4 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-4 hover:text-ink-2"
          aria-label="Clear search"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-3 sm:px-5">
      <span className="tabular">
        {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total}
      </span>
      <div className="flex gap-1.5">
        <Button size="sm" icon={<ChevronLeft />} disabled={page === 0} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" iconRight={<ChevronRight />} disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'neutral' | 'warning' | 'danger' | 'success' | 'brand';
  onClick?: () => void;
}) {
  const iconTone = {
    neutral: 'bg-subtle text-ink-3',
    warning: 'bg-warning-50 text-warning-600',
    danger: 'bg-danger-50 text-danger-600',
    success: 'bg-success-50 text-success-600',
    brand: 'bg-brand-50 text-brand-600',
  }[tone];
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex flex-col rounded-xl border border-line bg-surface p-4 text-left shadow-xs',
        onClick && 'transition-colors hover:border-line-strong hover:bg-subtle/40',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-ink-3">{label}</span>
        {icon && <span className={cn('flex size-7 items-center justify-center rounded-md [&_svg]:size-4', iconTone)}>{icon}</span>}
      </div>
      <span className="tabular mt-2 text-[24px] font-semibold leading-8 tracking-tight">{value}</span>
      {hint && <span className="mt-0.5 text-[12.5px] text-ink-3">{hint}</span>}
    </Comp>
  );
}

/** Confirmation dialog, optionally collecting a note. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'primary',
  loading,
  noteLabel,
  noteRequired,
  notePlaceholder,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  noteLabel?: string;
  noteRequired?: boolean;
  notePlaceholder?: string;
}) {
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setNote('');
      setTouched(false);
    }
    wasOpen.current = open;
  }, [open]);
  const invalid = noteRequired && note.trim().length < 5;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={loading}
            onClick={() => {
              setTouched(true);
              if (!invalid) onConfirm(note.trim());
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {noteLabel ? (
        <Field label={noteLabel} required={noteRequired} error={touched && invalid ? 'Please add at least 5 characters.' : null}>
          {(id, d) => (
            <Textarea
              id={id}
              aria-describedby={d}
              rows={3}
              value={note}
              placeholder={notePlaceholder}
              onChange={(e) => setNote(e.target.value)}
              invalid={touched && invalid}
            />
          )}
        </Field>
      ) : (
        <p className="text-[13.5px] text-ink-2">This action is recorded in the audit log.</p>
      )}
    </Dialog>
  );
}

/** Simple progress bar */
export function Progress({ value, tone = 'brand', className }: { value: number; tone?: 'brand' | 'success' | 'warning' | 'danger'; className?: string }) {
  const bar = { brand: 'bg-brand-500', success: 'bg-success-600', warning: 'bg-warning-600', danger: 'bg-danger-600' }[tone];
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', bar)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
