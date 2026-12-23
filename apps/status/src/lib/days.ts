import type { ServicePicture } from '#status/lib/picture';
import { type Span, secondsOf, shared } from '#status/lib/spans';

export const DAYS = 90;

/** One day of one service: how long it was watched, and how long of that it was down. */
export interface Day extends Span {
  watched: number;
  down: number;
}

const midnight = (now: number, back: number) => {
  const date = new Date(now * 1000);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - back).getTime() / 1000;
};

/** The last ninety days on the reader's own calendar, today last. */
export function daysOf({ watched, downs }: ServicePicture, now: number): Day[] {
  return Array.from({ length: DAYS }, (_, index) => {
    const back = DAYS - 1 - index;
    const day = { from: midnight(now, back), to: midnight(now, back - 1) };
    return {
      ...day,
      watched: secondsOf(shared(watched, [day])),
      down: secondsOf(shared(downs, [day])),
    };
  });
}

/**
 * Since when a service is watched, and the share of that time it was there, from 0 to 1. Null for
 * one nobody watched.
 */
export function uptime({ watched, downs }: ServicePicture) {
  const [first] = watched;
  return first ? { since: first.from, share: 1 - secondsOf(downs) / secondsOf(watched) } : null;
}
