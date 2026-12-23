import type { Feed, Incident, Why } from './feed';
import type { Watcher } from './services';

const DAY = 86_400;

/** How long a watcher remembers. */
export const KEEP_SECS = 90 * DAY;

const MOST_INCIDENTS = 1000;
const LONGEST_BETWEEN_ROUNDS = 180;
const SAME_INCIDENT_SECS = 300;

/** What one round found: each service asked, and what was wrong with it, if anything. */
export type Round = ReadonlyMap<string, Why | null>;

type Doubt = Feed['doubts'][string];

interface Track {
  incidents: readonly Incident[];
  doubt: Doubt | undefined;
}

export function firstFeed(watcher: Watcher, now: number): Feed {
  return { watcher, checkedAt: now, services: {}, doubts: {}, incidents: [], pauses: [] };
}

function begun(incidents: readonly Incident[], incident: Incident): Incident[] {
  const last = incidents.at(-1);
  if (last?.to && incident.from - last.to < SAME_INCIDENT_SECS) {
    return [...incidents.slice(0, -1), { ...last, to: null }];
  }
  return [...incidents, incident];
}

function ended(incidents: readonly Incident[], now: number): Incident[] {
  return incidents.map((each) => (each.to === null ? { ...each, to: now } : each));
}

function followed(
  track: Track,
  { service, why }: { service: string; why: Why | null },
  now: number,
) {
  const { incidents, doubt } = track;
  if (why === null) {
    return { incidents: ended(incidents, now), doubt: undefined };
  }
  if (incidents.at(-1)?.to === null) {
    return { incidents, doubt: undefined };
  }
  return doubt
    ? { incidents: begun(incidents, { service, ...doubt, to: null }), doubt: undefined }
    : { incidents, doubt: { from: now, why } };
}

function remembered(incidents: readonly Incident[], now: number): Incident[] {
  return incidents
    .filter(({ to }) => to === null || to > now - KEEP_SECS)
    .sort((a, b) => a.from - b.from)
    .slice(-MOST_INCIDENTS);
}

/**
 * The feed after one more round. A service that fails twice in a row has an incident, from the
 * first of the two, and one that fails again within five minutes of the last has the same one.
 */
export function advance(feed: Feed, round: Round, now: number): Feed {
  const paused = now - feed.checkedAt > LONGEST_BETWEEN_ROUNDS;
  const tracks = Array.from(round, ([service, why]) => {
    const track = {
      incidents: feed.incidents.filter((each) => each.service === service),
      doubt: paused ? undefined : feed.doubts[service],
    };
    return { service, ...followed(track, { service, why }, now) };
  });
  return {
    watcher: feed.watcher,
    checkedAt: now,
    services: Object.fromEntries(
      tracks.map(({ service }) => [
        service,
        Math.max(feed.services[service] ?? now, now - KEEP_SECS),
      ]),
    ),
    doubts: Object.fromEntries(
      tracks.flatMap(({ service, doubt }) => (doubt ? [[service, doubt]] : [])),
    ),
    incidents: remembered(
      tracks.flatMap(({ incidents }) => incidents),
      now,
    ),
    pauses: [...feed.pauses, ...(paused ? [{ from: feed.checkedAt, to: now }] : [])].filter(
      ({ to }) => to > now - KEEP_SECS,
    ),
  };
}
