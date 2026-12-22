import { useState } from 'react';

interface Attempt {
  busy: boolean;
  error: string | null;
}

const IDLE: Attempt = { busy: false, error: null };

/** Runs an action and says how it goes: `busy` while it runs, then `error` with
 * what `onFailed` makes of a failure, where `null` says nothing. A new run and
 * `clear` both drop the last error. */
export function useAttempt() {
  const [{ busy, error }, setAttempt] = useState(IDLE);
  const run = async (
    action: () => Promise<unknown>,
    onFailed: (reason: unknown) => string | null,
  ) => {
    setAttempt({ busy: true, error: null });
    try {
      await action();
      setAttempt(IDLE);
    } catch (reason) {
      setAttempt({ busy: false, error: onFailed(reason) });
    }
  };
  const clear = () => setAttempt((now) => ({ ...now, error: null }));
  return { busy, error, run, clear };
}
