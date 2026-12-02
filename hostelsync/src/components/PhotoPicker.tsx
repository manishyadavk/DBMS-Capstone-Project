import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { validateImage } from '../services/storageService';
import { cn } from '../lib/format';

/** Select images with previews and client-side validation (uploads happen on submit). */
export function PhotoPicker({
  files,
  onChange,
  max = 3,
  label = 'Add photos',
  hint = 'JPEG, PNG or WebP. Large photos are resized automatically.',
  capture,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
  label?: string;
  hint?: string;
  capture?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      const problem = validateImage(f);
      if (problem) {
        setError(problem);
        continue;
      }
      if (next.length >= max) {
        setError(`You can attach up to ${max} photos.`);
        break;
      }
      next.push(f);
      setError(null);
    }
    onChange(next);
    if (input.current) input.current.value = '';
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {previews.map((src, i) => (
          <div key={src} className="group relative size-20 overflow-hidden rounded-lg border border-line bg-subtle">
            <img src={src} alt={`Selected photo ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(files.filter((_, idx) => idx !== i))}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink"
              aria-label={`Remove photo ${i + 1}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={cn(
              'flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-ink-3 transition-colors hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700',
            )}
          >
            <ImagePlus className="size-5" />
            <span className="text-[11px] font-medium">{label}</span>
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={max > 1}
        capture={capture ? 'environment' : undefined}
        className="sr-only"
        onChange={(e) => add(e.target.files)}
        tabIndex={-1}
      />
      <p className={cn('mt-1.5 text-[12px]', error ? 'text-danger-600' : 'text-ink-3')}>{error ?? hint}</p>
    </div>
  );
}
