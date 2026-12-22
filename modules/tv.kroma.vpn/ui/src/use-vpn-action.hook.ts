import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';

/** Writes to the server and calls `onDone` once it took. `error` is what the
 *  server said, or what `describe` makes of the failure. */
export function useVpnAction(onDone: () => void, describe?: (cause: unknown) => string) {
  const t = useT();
  const { busy, error, run } = useAsyncAction();
  const act = (write: () => Promise<unknown>) =>
    run(
      async () => {
        await write();
        onDone();
      },
      describe ?? ((cause) => apiErrorText(cause, t('requests.actionFailed'))),
    );
  return { busy, error, act };
}
