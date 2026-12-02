import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useToast } from '../components/ui/Toast';
import { errorMessage } from '../lib/errors';

/**
 * Wraps a write operation with consistent UX: loading state, success toast,
 * human-readable error toast and cache invalidation.
 */
export function useAction<TArgs, TResult = unknown>(
  fn: (args: TArgs) => Promise<TResult>,
  opts: {
    success?: string | ((result: TResult, args: TArgs) => string | null);
    errorTitle?: string;
    invalidate?: QueryKey[];
    onSuccess?: (result: TResult, args: TArgs) => void;
  } = {},
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, args) => {
      await Promise.all((opts.invalidate ?? []).map((key) => qc.invalidateQueries({ queryKey: key })));
      const msg = typeof opts.success === 'function' ? opts.success(result, args) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(result, args);
    },
    onError: (err) => {
      toast.error(opts.errorTitle ?? 'Action failed', errorMessage(err));
    },
  });
}
