import type { PostgrestError } from '@supabase/supabase-js';

/** Unwrap a Supabase response: throw on error, return typed data. */
export function unwrap<T>(res: { data: unknown; error: PostgrestError | Error | null }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

/** Same as unwrap but for calls where only success matters. */
export function check(res: { error: PostgrestError | Error | null }): void {
  if (res.error) throw res.error;
}
