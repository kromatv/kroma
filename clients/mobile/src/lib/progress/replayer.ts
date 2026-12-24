import {
  type ProgressAccount,
  type ProgressQueue,
  type ProgressTarget,
  replayBackoffMs,
} from '@kromatv/core';

/** Sends what the queue holds for one account, and again after a growing pause for as
 *  long as the server refuses some of it. */
export interface Replayer {
  /** Now, whatever pause was left, and the next refusals count from one again. */
  restart: () => void;
  stop: () => void;
}

export function replayer(
  queue: Pick<ProgressQueue, 'replay'>,
  account: ProgressAccount,
  target: ProgressTarget,
): Replayer {
  let live = true;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const pass = async () => {
    clearTimeout(timer);
    const report = await queue.replay(account, target).catch(() => null);
    clearTimeout(timer);
    failures = report?.kept ? failures + 1 : 0;
    if (live && failures > 0) {
      timer = setTimeout(() => void pass(), replayBackoffMs(failures));
    }
  };

  return {
    restart: () => {
      failures = 0;
      void pass();
    },
    stop: () => {
      live = false;
      clearTimeout(timer);
    },
  };
}
