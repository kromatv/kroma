import type { Carried, Pace } from './pace-meter';

/** A title on its way, and its size as far as it can be told before the
 * transfer says so. */
export interface Load {
  id: string;
  size: number | null;
}

/** A title, or all of them: its bytes, and the seconds until the last one is on
 * the phone. Null is what cannot be told yet, or while nothing arrives. */
export interface Arrival extends Carried {
  seconds: number | null;
}

/** Each title's {@link Arrival} by id, and the one of the whole queue. */
export interface Forecast {
  titles: ReadonlyMap<string, Arrival>;
  whole: Arrival;
}

const add = (sum: number | null, more: number | null) =>
  sum === null || more === null ? null : sum + more;

const secondsFor = (bytes: number | null, rate: number | null) =>
  bytes === null || !rate ? null : bytes / rate;

function carriedOf({ id, size }: Load, { carried }: Pace): Carried {
  const done = carried[id]?.done ?? 0;
  const whole = carried[id]?.total ?? size;
  return { done, total: whole === null ? null : Math.max(whole, done) };
}

/** When each of `loads` is on the phone, taken one after the other in the order
 * given, at the speed of `pace`. */
export function forecastOf(loads: readonly Load[], pace: Pace): Forecast {
  const titles = new Map<string, Arrival>();
  let ahead: number | null = 0;
  for (const load of loads) {
    const { done, total } = carriedOf(load, pace);
    ahead = add(ahead, total === null ? null : total - done);
    titles.set(load.id, { done, total, seconds: secondsFor(ahead, pace.rate) });
  }
  const done = Object.values(pace.carried).reduce((sum, title) => sum + title.done, 0);
  return {
    titles,
    whole: { done, total: add(ahead, done), seconds: secondsFor(ahead, pace.rate) },
  };
}
