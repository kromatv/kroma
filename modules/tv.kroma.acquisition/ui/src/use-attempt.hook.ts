import { apiErrorText } from '@kromatv/client';
import { useAsyncAction, useT } from '@kromatv/module-sdk';

/** Runs steps one at a time and keeps why they failed: the server's own words
 *  when it gave any. */
export function useAttempt() {
  const t = useT();
  const { busy, error, run } = useAsyncAction();
  const attempt = (steps: () => Promise<void>) =>
    run(steps, (cause) => apiErrorText(cause, t('requests.actionFailed')));
  return { busy, error, attempt };
}
