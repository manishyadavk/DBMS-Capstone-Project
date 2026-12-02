import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, ImageOff, Trash2, X } from 'lucide-react';
import { useSignedUrls } from '../hooks/queries';
import type { Bucket } from '../services/storageService';
import { cn } from '../lib/format';
import { Skeleton } from './ui/States';

export interface GalleryPhoto {
  id: string;
  path: string;
  caption?: string | null;
  meta?: ReactNode;
  tag?: ReactNode;
  onDelete?: () => void;
}

/** Thumbnails for private Storage objects (signed URLs) with a keyboard-friendly lightbox. */
export function PhotoGallery({ bucket, photos, emptyText }: { bucket: Bucket; photos: GalleryPhoto[]; emptyText?: string }) {
  const paths = photos.map((p) => p.path);
  const { data: urls, isLoading } = useSignedUrls(bucket, paths);
  const [index, setIndex] = useState<number | null>(null);

  if (!photos.length) return emptyText ? <p className="text-[13px] text-ink-3">{emptyText}</p> : null;

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {photos.map((p, i) => {
          const url = urls?.[p.path];
          return (
            <div key={p.id} className="group relative">
              <button
                type="button"
                onClick={() => url && setIndex(i)}
                disabled={!url}
                className="relative block aspect-square w-full overflow-hidden rounded-lg border border-line bg-subtle"
                aria-label={p.caption ? `View photo: ${p.caption}` : 'View photo'}
              >
                {isLoading ? (
                  <Skeleton className="size-full rounded-none" />
                ) : url ? (
                  <img src={url} alt={p.caption ?? 'Evidence photo'} loading="lazy" className="size-full object-cover transition-transform group-hover:scale-[1.03]" />
                ) : (
                  <span className="flex size-full flex-col items-center justify-center gap-1 text-ink-4">
                    <ImageOff className="size-5" />
                    <span className="text-[10.5px]">Photo unavailable</span>
                  </span>
                )}
                {p.tag && <span className="absolute left-1.5 top-1.5">{p.tag}</span>}
              </button>
              {p.onDelete && (
                <button
                  type="button"
                  onClick={p.onDelete}
                  className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-md bg-surface/90 text-danger-600 shadow-sm opacity-100 transition-opacity hover:bg-surface sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label="Delete photo"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
              {p.caption && <p className="mt-1 truncate text-[11.5px] text-ink-3">{p.caption}</p>}
            </div>
          );
        })}
      </div>
      {createPortal(
        <AnimatePresence>
          {index !== null && urls?.[photos[index].path] && (
            <Lightbox
              url={urls[photos[index].path]!}
              caption={photos[index].caption}
              meta={photos[index].meta}
              hasPrev={index > 0}
              hasNext={index < photos.length - 1}
              onPrev={() => setIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
              onNext={() => setIndex((i) => (i !== null && i < photos.length - 1 ? i + 1 : i))}
              onClose={() => setIndex(null)}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function Lightbox({
  url,
  caption,
  meta,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}: {
  url: string;
  caption?: string | null;
  meta?: ReactNode;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col bg-black/90"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowLeft') onPrev();
        if (e.key === 'ArrowRight') onNext();
      }}
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          {caption && <p className="truncate text-[14px] font-medium">{caption}</p>}
          {meta && <p className="text-[12.5px] text-white/60">{meta}</p>}
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-2 text-white/80 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-4 pb-6">
        <img src={url} alt={caption ?? 'Photo'} className="max-h-full max-w-full rounded-md object-contain" onClick={(e) => e.stopPropagation()} />
        {hasPrev && (
          <NavBtn side="left" onClick={onPrev} label="Previous photo">
            <ChevronLeft />
          </NavBtn>
        )}
        {hasNext && (
          <NavBtn side="right" onClick={onNext} label="Next photo">
            <ChevronRight />
          </NavBtn>
        )}
      </div>
    </motion.div>
  );
}

function NavBtn({ side, onClick, label, children }: { side: 'left' | 'right'; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        'absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 [&_svg]:size-5',
        side === 'left' ? 'left-4' : 'right-4',
      )}
    >
      {children}
    </button>
  );
}
