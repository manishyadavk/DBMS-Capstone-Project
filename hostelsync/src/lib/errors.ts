/** Turn Supabase / Postgres / network errors into short, human messages. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback;
  const raw =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  if (!raw) return fallback;

  const map: Array<[RegExp, string]> = [
    [/Invalid login credentials/i, 'Incorrect e-mail or password.'],
    [/Email not confirmed/i, 'Please confirm your e-mail address first — check your inbox for the link.'],
    [/User already registered/i, 'An account with this e-mail already exists. Try signing in instead.'],
    [/Password should be at least/i, 'Password is too short.'],
    [/rate limit|too many requests/i, 'Too many attempts. Please wait a minute and try again.'],
    [/Failed to fetch|NetworkError|Load failed/i, 'Cannot reach the server. Check your connection and try again.'],
    [/JWT expired|invalid jwt|session.*expired/i, 'Your session has expired. Please sign in again.'],
    [/row-level security|permission denied|violates row-level/i, 'You do not have permission to do that.'],
    [/duplicate key value.*room_number/i, 'A room with this number already exists in your hostel.'],
    [/duplicate key value.*block_code/i, 'A block with this code already exists.'],
    [/violates foreign key constraint.*room/i, 'This room still has history (allocations or tasks) and cannot be deleted. Mark it inactive instead.'],
    [/rooms_occupancy_within_capacity/i, 'Capacity cannot be lower than the current number of residents.'],
    [/mime type|invalid_mime_type/i, 'Only JPEG, PNG or WebP images are allowed.'],
    [/exceeded the maximum allowed size|Payload too large/i, 'Image is larger than 5 MB.'],
  ];
  for (const [re, msg] of map) if (re.test(raw)) return msg;
  // Messages raised by our own database functions are already human-readable.
  return raw.length < 220 ? raw : fallback;
}
