import type { Incident, ServedFeed } from '@kromatv/status-watch/feed';
import { SERVICES, type Service, type ServiceId } from '@kromatv/status-watch/services';
import { joined, type Span, shared, without } from '#status/lib/spans';

const STALE_AFTER_SECS = 300;

export type State = 'well' | 'down' | 'unknown';

interface Seen {
  state: State;
  watched: Span[];
  downs: Span[];
}

/** One service, from both watchers at once. */
export interface ServicePicture extends Seen {
  id: ServiceId;
  plan: Service['plan'];
}

/** What the page draws: every service, and when it was last looked at. */
export interface Picture {
  now: number;
  checkedAt: number | null;
  services: ServicePicture[];
}

const NOTHING: Seen = { state: 'unknown', watched: [], downs: [] };

const isFresh = ({ now, checkedAt }: ServedFeed) => now - checkedAt < STALE_AFTER_SECS;

function stateOf(feed: ServedFeed, incidents: readonly Incident[]): State {
  if (!isFresh(feed)) {
    return 'unknown';
  }
  return incidents.some(({ to }) => to === null) ? 'down' : 'well';
}

function seenBy(feed: ServedFeed | undefined, id: ServiceId): Seen {
  const since = feed?.services[id];
  if (!feed || since === undefined) {
    return NOTHING;
  }
  const incidents = feed.incidents.filter(({ service }) => service === id);
  const watched = without([{ from: since, to: feed.checkedAt }], feed.pauses);
  return {
    state: stateOf(feed, incidents),
    watched,
    downs: shared(
      incidents.map(({ from, to }) => ({ from, to: to ?? feed.checkedAt })),
      watched,
    ),
  };
}

function together(outside: Seen, other: Seen): Seen {
  return {
    state: outside.state === 'unknown' ? other.state : outside.state,
    watched: joined([...outside.watched, ...other.watched]),
    downs: joined([
      ...outside.downs,
      ...shared(other.downs, without(other.watched, outside.watched)),
    ]),
  };
}

/**
 * Lays what the watchers know over each other. About each service the one that stands outside of
 * it is believed, and the other fills the time that one was not looking.
 */
export function pictureOf(feeds: readonly ServedFeed[], now: number): Picture {
  const services = SERVICES.map(({ id, plan, outside }) => {
    const believed = feeds.find(({ watcher }) => watcher === outside);
    const other = feeds.find(({ watcher }) => watcher !== outside);
    return Object.assign(together(seenBy(believed, id), seenBy(other, id)), { id, plan });
  });
  return {
    now,
    checkedAt: feeds.length ? Math.max(...feeds.map(({ checkedAt }) => checkedAt)) : null,
    services,
  };
}

export type Overall = 'well' | 'some' | 'all' | 'unknown';

/** The one thing to say about all of KROMA. */
export function overall({ services }: Picture): Overall {
  const states = services.map(({ state }) => state);
  if (states.every((state) => state === 'down')) {
    return 'all';
  }
  if (states.includes('down')) {
    return 'some';
  }
  return states.includes('unknown') ? 'unknown' : 'well';
}
