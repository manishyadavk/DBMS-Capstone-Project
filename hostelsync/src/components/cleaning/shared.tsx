import { CalendarClock, MapPin, User } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { CLEANING_STATUS } from '../../lib/constants';
import type { CleaningStatus, CleaningTask } from '../../lib/types';
import { cn, formatSchedule } from '../../lib/format';

export function CleaningStatusBadge({ status }: { status: CleaningStatus }) {
  const s = CLEANING_STATUS[status];
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function roomLabel(task: Pick<CleaningTask, 'room'>) {
  return task.room?.room_number ?? 'Room';
}

export function TaskRow({
  task,
  staffName,
  onOpen,
  showStaff = true,
  highlight,
}: {
  task: CleaningTask;
  staffName?: string;
  onOpen: () => void;
  showStaff?: boolean;
  highlight?: boolean;
}) {
  const done = task.checklist.filter((c) => c.done).length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle/70 sm:px-5',
        highlight && 'bg-warning-50/40',
      )}
    >
      <span className="flex h-10 min-w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-line bg-subtle px-1.5 text-center">
        <span className="text-[10px] font-medium uppercase leading-none text-ink-4">Room</span>
        <span className="mt-1 whitespace-nowrap text-[12px] font-semibold leading-none text-ink">{roomLabel(task)}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="truncate text-[13.5px] font-medium">{task.service_type}</p>
          {task.reclean_count > 0 && <Badge tone="brand">Re-clean ×{task.reclean_count}</Badge>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" />
            {roomLabel(task)}
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-3.5" />
            {formatSchedule(task.scheduled_date, task.scheduled_time)}
          </span>
          {showStaff && (
            <span className="inline-flex items-center gap-1">
              <User className="size-3.5" />
              {staffName ?? 'Unassigned'}
            </span>
          )}
          {task.status === 'in_progress' && task.checklist.length > 0 && (
            <span className="tabular">
              {done}/{task.checklist.length} done
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <CleaningStatusBadge status={task.status} />
        <span className="font-mono text-[11px] text-ink-4">{task.task_code}</span>
      </div>
    </button>
  );
}
