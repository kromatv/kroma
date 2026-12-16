// The kit's binding of @kromatv/core's value formatters to the active locale, so
// a screen never has to carry one around. Lives here rather than in core
// because this is where the locale context is, and it is what every shell and
// every module already reaches for when it wants `useT`.
//
// Standing alone rather than throwing outside an <I18nProvider>: a byte size is
// exactly what a kit component or an error boundary rendered above the provider
// wants to show. Its unit comes from a catalog like every word here, so above a
// provider these answer in the default locale, the same fallback `useTDefault`
// documents. That is the whole contract, and the test beside this file holds it
// in place.

import type { Locale, Translate } from '@kromatv/i18n';
import {
  decimal,
  formatBytes,
  formatDuration,
  formatElapsed,
  formatHours,
  formatMbps,
  formatStamp,
  formatTimecodeMs,
  formatUptime,
  type Language,
} from '#ui/lib/language/intl';
import { useLocaleDefault, useTDefault } from './i18n';

export interface Format {
  /** A byte size in the locale's units: `1,5 Go` / `1.5 GB`. */
  bytes: (bytes: number) => string;
  /** A fixed-point number with the locale's separator. One decimal by default. */
  decimal: (n: number, digits?: number) => string;
  /** How long ago a timestamp was, in words, from an ISO string or epoch
   *  milliseconds. Null reads as "never". */
  elapsed: (at: string | number | null | undefined) => string;
  /** A timestamp in full, date and time of day, for a log where "2 days ago"
   *  would collapse rows a reader needs to tell apart. Null where there is no
   *  readable timestamp, so a caller picks its own dash. */
  stamp: (at: string | number | null | undefined) => string | null;
  /** Uptime at the coarsest useful scale, from seconds. */
  uptime: (seconds: number) => string;
  /** Watch time to the minute, from milliseconds. */
  duration: (ms: number) => string;
  /** Hours with one decimal for a chart axis, from milliseconds. */
  hours: (ms: number) => string;
  /** A throughput figure, one decimal, no unit. */
  mbps: (n: number) => string;
  /** A scrub-bar timecode, from milliseconds. */
  timecode: (ms: number) => string;
}

// One set per translator for the whole app, not one per mounted component:
// these are called from table cells and download rows, where fifty of them
// would mean fifty identical objects and four hundred identical closures. The
// translator rather than the locale is the key because `elapsed` and `uptime`
// render their unit through it, so a Format built against an older one keeps
// saying what that one said; one translator is handed out per locale, so this
// is no coarser.
const BOUND = new WeakMap<Translate, Format>();

function formatFor(locale: Locale, t: Translate): Format {
  const cached = BOUND.get(t);
  if (cached) {
    return cached;
  }
  const language: Language = { locale, t };
  const bound: Format = {
    bytes: (bytes) => formatBytes(language, bytes),
    decimal: (n, digits) => decimal(language, n, digits),
    elapsed: (at) => formatElapsed(language, at),
    stamp: (at) => formatStamp(locale, at),
    uptime: (seconds) => formatUptime(t, seconds),
    duration: (ms) => formatDuration(t, ms),
    hours: (ms) => formatHours(language, ms),
    mbps: (n) => formatMbps(language, n),
    timecode: formatTimecodeMs,
  };
  BOUND.set(t, bound);
  return bound;
}

/** Every value formatter, bound to the locale on screen. */
export function useFormat(): Format {
  return formatFor(useLocaleDefault(), useTDefault());
}
