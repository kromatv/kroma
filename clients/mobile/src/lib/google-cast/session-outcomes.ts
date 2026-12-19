/** One wait for a session to open: `opened` settles true when the SDK reports
 *  a session, false when it reports a failure, on `cancel`, or past the
 *  timeout. */
export interface SessionWait {
  opened: Promise<boolean>;
  cancel(): void;
}

/** Every wait in progress, settled together by what the SDK reports next. */
export interface SessionOutcomes {
  wait(timeoutMs: number): SessionWait;
  settle(opened: boolean): void;
}

type Finish = (opened: boolean) => void;

function waitFor(waiting: Set<Finish>, timeoutMs: number): SessionWait {
  let resolveOpened: Finish | undefined;
  const opened = new Promise<boolean>((resolve) => {
    resolveOpened = resolve;
  });
  const finish: Finish = (value) => {
    clearTimeout(timer);
    waiting.delete(finish);
    resolveOpened?.(value);
  };
  const timer = setTimeout(() => finish(false), timeoutMs);
  waiting.add(finish);
  return { opened, cancel: () => finish(false) };
}

export function createSessionOutcomes(): SessionOutcomes {
  const waiting = new Set<Finish>();
  return {
    wait: (timeoutMs) => waitFor(waiting, timeoutMs),
    settle(opened) {
      for (const finish of waiting) {
        finish(opened);
      }
    },
  };
}
