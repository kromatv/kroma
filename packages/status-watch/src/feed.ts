import { z } from 'zod';

const Secs = z.number().int().nonnegative();

/**
 * What went wrong: no way to a relay, no answer at all, an error, or an answer that is not the
 * right one.
 */
export const Why = z.enum(['unreached', 'silent', 'error', 'wrong']);
export type Why = z.infer<typeof Why>;

export const Incident = z.object({
  service: z.string().nonempty(),
  from: Secs,
  to: Secs.nullable(),
  why: Why,
});
export type Incident = z.infer<typeof Incident>;

export const Pause = z.object({ from: Secs, to: Secs });
export type Pause = z.infer<typeof Pause>;

/** What one watcher knows. Every time is in seconds since 1970. */
export const Feed = z.object({
  watcher: z.enum(['edge', 'host']),
  checkedAt: Secs,
  /** Since when each service is watched, as far back as the watcher remembers. */
  services: z.record(z.string(), Secs),
  /** What failed the last time, once: not an incident until it fails again. */
  doubts: z.record(z.string(), z.object({ from: Secs, why: Why })),
  incidents: z.array(Incident),
  /** When the watcher itself was not there to look. */
  pauses: z.array(Pause),
});
export type Feed = z.infer<typeof Feed>;

/** A feed as it is served, with the time it was asked for: a reader's own clock may be wrong. */
export const ServedFeed = Feed.extend({ now: Secs });
export type ServedFeed = z.infer<typeof ServedFeed>;
