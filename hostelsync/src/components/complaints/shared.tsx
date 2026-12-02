import { Badge } from '../ui/Badge';
import { COMPLAINT_CATEGORY, COMPLAINT_PRIORITY, COMPLAINT_STATUS } from '../../lib/constants';
import type { Complaint, ComplaintPriority, ComplaintStatus } from '../../lib/types';
import { cn, timeAgo } from '../../lib/format';

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  const s = COMPLAINT_STATUS[status];
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: ComplaintPriority }) {
  const p = COMPLAINT_PRIORITY[priority];
  return <Badge tone={p.tone}>{p.label}</Badge>;
}

export function ComplaintRow({
  complaint,
  onOpen,
  assignee,
  reporter,
}: {
  complaint: Complaint;
  onOpen: () => void;
  assignee?: string;
  reporter?: string;
}) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle/70 sm:px-5">
      <span
        className={cn(
          'mt-1.5 size-2 shrink-0 rounded-full',
          complaint.priority === 'urgent' ? 'bg-danger-600' : complaint.priority === 'high' ? 'bg-warning-600' : 'bg-line-strong',
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[13.5px] font-medium">{complaint.title}</p>
        </div>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12.5px] text-ink-3">
          <span className="font-mono text-ink-4">{complaint.ticket_number}</span>
          <span>{COMPLAINT_CATEGORY[complaint.category]}</span>
          {complaint.room?.room_number && <span>· Room {complaint.room.room_number}</span>}
          {reporter && <span>· {reporter}</span>}
          <span>· {timeAgo(complaint.created_at)}</span>
          {assignee && <span>· Assigned to {assignee}</span>}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <ComplaintStatusBadge status={complaint.status} />
        <PriorityBadge priority={complaint.priority} />
      </div>
    </button>
  );
}
