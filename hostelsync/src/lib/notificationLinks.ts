import type { AppNotification, Role } from './types';

/** Where clicking a notification should take the user. */
export function notificationHref(n: AppNotification, role: Role): string {
  switch (n.related_entity_type) {
    case 'cleaning_task':
      return n.related_entity_id ? `/cleaning?task=${n.related_entity_id}` : '/cleaning';
    case 'complaint':
      return n.related_entity_id ? `/complaints?id=${n.related_entity_id}` : '/complaints';
    case 'notice':
      return '/notices';
    case 'room_allocation':
      return role === 'warden' ? '/residents' : '/';
    case 'staff':
      return role === 'warden' ? '/staff' : '/';
    default:
      return '/notifications';
  }
}
