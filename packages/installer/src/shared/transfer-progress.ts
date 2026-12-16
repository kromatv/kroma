import type { LogLine } from './run';

const STEP_PERCENT = 20;

/** A progress callback that logs `<what>, <n>%` each time another fifth of the bytes has gone. */
export function transferProgress(
  what: string,
  log: LogLine,
): (sent: number, total: number) => void {
  let reported = 0;
  return (sent, total) => {
    const percent = total > 0 ? Math.floor((sent / total) * 100) : 0;
    if (percent < reported + STEP_PERCENT) {
      return;
    }
    reported = percent;
    log(`${what}, ${percent}%`);
  };
}
