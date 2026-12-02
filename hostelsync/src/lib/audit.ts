import type { AuditLog } from './types';

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

/** Human sentence for an audit log entry (actor name is rendered separately). */
export function describeAudit(a: AuditLog): string {
  const d = a.details ?? {};
  const task = str(d.task);
  const room = str(d.room);
  const ticket = str(d.ticket);
  switch (a.action) {
    case 'cleaning.created':
      return `scheduled ${task} for room ${room}`;
    case 'cleaning.in_progress':
      return `started cleaning ${task}${room ? ` (room ${room})` : ''}`;
    case 'cleaning.awaiting_verification':
      return `submitted ${task}${room ? ` (room ${room})` : ''} for verification`;
    case 'cleaning.verified':
      return `verified ${task}${room ? ` (room ${room})` : ''}`;
    case 'cleaning.disputed':
      return `disputed ${task}${room ? ` (room ${room})` : ''}`;
    case 'cleaning.reclean_scheduled':
      return `scheduled a re-clean for ${task}`;
    case 'cleaning.cancelled':
      return `cancelled ${task}`;
    case 'cleaning.reassigned':
      return `reassigned ${task}`;
    case 'cleaning.reminder_sent':
      return `sent a verification reminder for ${task}`;
    case 'complaint.submitted':
      return `submitted complaint ${ticket}`;
    case 'complaint.assigned':
      return `assigned ${ticket}${d.assignee ? ` to ${str(d.assignee)}` : ''}`;
    case 'allocation.created':
      return `allocated room ${room} to ${str(d.resident)}`;
    case 'allocation.changed':
      return `moved ${str(d.resident)} to room ${room}`;
    case 'allocation.ended':
      return 'ended a room allocation';
    case 'room.created':
      return `created room ${room}`;
    case 'room.updated':
      return `updated room ${room}`;
    case 'room.deleted':
      return `deleted room ${room}`;
    case 'notice.published':
      return `published notice “${str(d.title)}”`;
    case 'notice.deleted':
      return `deleted notice “${str(d.title)}”`;
    case 'staff.invited':
      return `invited ${str(d.email)} as staff`;
    case 'staff.invitation_accepted':
      return 'accepted a staff invitation';
    case 'staff.invitation_revoked':
      return 'revoked a staff invitation';
    case 'staff.promoted':
      return `made ${str(d.name)} a staff member`;
    case 'warden.provisioned':
      return 'was provisioned as warden';
    case 'account.suspended':
      return `suspended ${str(d.name)}`;
    case 'account.active':
      return `reactivated ${str(d.name)}`;
    default:
      if (a.action.startsWith('complaint.')) return `moved ${ticket} to ${a.action.split('.')[1].replace('_', ' ')}`;
      return a.action.replace(/[._]/g, ' ');
  }
}
