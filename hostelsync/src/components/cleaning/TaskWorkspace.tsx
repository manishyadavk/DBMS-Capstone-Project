import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Loader2, Play, Send } from 'lucide-react';
import { Button } from '../ui/Button';
import { Field, Input, Textarea } from '../ui/Field';
import { InlineAlert } from '../ui/States';
import { Progress } from '../ui/Misc';
import { PhotoGallery } from '../PhotoGallery';
import { useAction } from '../../hooks/useAction';
import { useTaskEvidence } from '../../hooks/queries';
import { useToast } from '../ui/Toast';
import { cleaningService } from '../../services/cleaningService';
import { validateImage } from '../../services/storageService';
import type { CleaningTask } from '../../lib/types';
import { cn, formatDateTime } from '../../lib/format';
import { errorMessage } from '../../lib/errors';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Staff execution panel: start → tick checklist → upload evidence → submit.
 * Each step is persisted through a database function.
 */
export function TaskWorkspace({ task, onSubmitted }: { task: CleaningTask; onSubmitted?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const evidence = useTaskEvidence(task.id);
  const [done, setDone] = useState<string[]>(() => task.checklist.filter((c) => c.done).map((c) => c.id));
  const [notes, setNotes] = useState(task.staff_notes ?? '');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDone(task.checklist.filter((c) => c.done).map((c) => c.id));
  }, [task.id, task.checklist]);
  useEffect(() => setNotes(task.staff_notes ?? ''), [task.id, task.staff_notes]);

  const inProgress = task.status === 'in_progress';
  const canStart = task.status === 'scheduled' || task.status === 'reclean_scheduled';

  // Only photos from the current cleaning cycle count towards submission.
  const cyclePhotos = useMemo(
    () =>
      (evidence.data ?? []).filter(
        (e) => e.kind === 'staff_evidence' && (!task.started_at || new Date(e.uploaded_at) >= new Date(task.started_at)),
      ),
    [evidence.data, task.started_at],
  );

  const start = useAction(() => cleaningService.start(task.id), {
    success: 'Cleaning started',
    invalidate: [['tasks'], ['task', task.id]],
  });

  const save = useAction(
    (ids: string[]) => cleaningService.saveProgress(task.id, ids, notes.trim() || null),
    { errorTitle: 'Couldn’t save checklist', invalidate: [['task', task.id]] },
  );

  const submit = useAction(() => cleaningService.submit(task.id, notes.trim() || null), {
    success: 'Submitted for resident verification',
    invalidate: [['tasks'], ['task', task.id], ['report']],
    onSuccess: () => onSubmitted?.(),
  });

  const toggle = (id: string) => {
    if (!inProgress) return;
    const prev = done;
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    save.mutate(next, { onError: () => setDone(prev) });
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      const problem = validateImage(file);
      if (problem) {
        toast.error('Photo not added', problem);
        continue;
      }
      setUploading(file.name);
      try {
        await cleaningService.addEvidence(task.id, file, 'staff_evidence', caption || 'After cleaning');
      } catch (err) {
        toast.error('Upload failed', errorMessage(err));
      }
    }
    setUploading(null);
    setCaption('');
    if (fileInput.current) fileInput.current.value = '';
    await qc.invalidateQueries({ queryKey: ['task', task.id, 'evidence'] });
  };

  const removePhoto = useAction(cleaningService.removeEvidence, {
    success: 'Photo removed',
    invalidate: [['task', task.id, 'evidence']],
  });

  const total = task.checklist.length;
  const pct = total ? (done.length / total) * 100 : 0;
  const allDone = total > 0 && done.length === total;
  const blockers = [
    !allDone && 'complete every checklist item',
    cyclePhotos.length === 0 && 'upload at least one photo',
  ].filter(Boolean) as string[];

  if (canStart) {
    return (
      <div className="rounded-xl border border-line bg-subtle/60 p-4">
        <p className="text-[13.5px] font-medium">
          {task.status === 'reclean_scheduled' ? 'Re-clean requested' : 'Ready to start'}
        </p>
        <p className="mt-0.5 text-[13px] text-ink-3">
          {task.status === 'reclean_scheduled'
            ? 'The resident disputed the previous cleaning. Review their notes and photos below, then start again.'
            : 'Start the task when you arrive at the room. The checklist and photo upload unlock once started.'}
        </p>
        {task.warden_notes && task.status === 'reclean_scheduled' && (
          <InlineAlert tone="info" className="mt-3" title="Warden instructions">
            {task.warden_notes}
          </InlineAlert>
        )}
        <Button className="mt-3" variant="primary" icon={<Play />} loading={start.isPending} onClick={() => start.mutate(undefined)}>
          Start cleaning
        </Button>
      </div>
    );
  }

  if (!inProgress) return null;

  return (
    <div className="space-y-5">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Checklist</h3>
          <span className="flex items-center gap-2 text-[12.5px] text-ink-3">
            {save.isPending && <Loader2 className="size-3.5 animate-spin" />}
            <span className="tabular">
              {done.length}/{total}
            </span>
          </span>
        </div>
        <Progress value={pct} tone={allDone ? 'success' : 'brand'} className="mb-3" />
        <ul className="space-y-1.5">
          {task.checklist.map((item) => {
            const checked = done.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggle(item.id)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-[13.5px] transition-colors',
                    checked ? 'border-success-600/25 bg-success-50/60 text-ink-2' : 'border-line hover:bg-subtle',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-md border',
                      checked ? 'border-success-600 bg-success-600 text-white' : 'border-line-strong bg-surface',
                    )}
                  >
                    {checked && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                  <span className={cn(checked && 'line-through decoration-ink-4')}>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Evidence photos</h3>
        <PhotoGallery
          bucket="cleaning-evidence"
          photos={cyclePhotos.map((e) => ({
            id: e.id,
            path: e.photo_path,
            caption: e.caption,
            meta: formatDateTime(e.uploaded_at),
            onDelete: () => removePhoto.mutate(e),
          }))}
        />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Caption (optional), e.g. Bathroom floor"
            value={caption}
            maxLength={200}
            onChange={(e) => setCaption(e.target.value)}
            aria-label="Photo caption"
          />
          <Button
            icon={uploading ? <Loader2 className="animate-spin" /> : <Camera />}
            disabled={!!uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? 'Uploading…' : 'Add photo'}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => upload(e.target.files)}
          />
        </div>
      </section>

      <Field label="Notes for the resident (optional)">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (task.staff_notes ?? '') && save.mutate(done)}
          />
        )}
      </Field>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-subtle/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[12.5px] text-ink-3">
          {blockers.length ? `Before submitting: ${blockers.join(' and ')}.` : 'Everything is ready. The resident will be asked to verify.'}
        </p>
        <Button variant="primary" icon={<Send />} disabled={blockers.length > 0} loading={submit.isPending} onClick={() => submit.mutate(undefined)}>
          Submit for verification
        </Button>
      </div>
    </div>
  );
}
