import { buildOf, type Ping, size } from './schemas';
import type { DailyRow, InstanceRow, Store } from './store';

type Current = Extract<Ping, { schema: 4 }>;

export function ping(overrides: Partial<Current> = {}): Current {
  return {
    schema: 4,
    id: 'a'.repeat(64),
    version: '1.4.2',
    commit: 'cafed00d',
    target: 'aarch64-apple-darwin',
    install: 'docker',
    clients: { tv: 1, mobile: 2, desktop: 0 },
    locales: ['fr-ch'],
    modules: ['tv.kroma.torrents'],
    users: 3,
    titles: 1240,
    build: 3_488_516,
    ...overrides,
  };
}

export function row(overrides: Partial<InstanceRow> = {}): InstanceRow {
  return {
    id: 'a'.repeat(64),
    firstSeen: 0,
    lastSeen: 0,
    version: '1.4.2',
    target: 'aarch64-apple-darwin',
    install: 'docker',
    country: 'CH',
    clients: { tv: 1, mobile: 2, desktop: 0 },
    locales: ['fr-ch'],
    modules: ['tv.kroma.torrents'],
    users: 3,
    titles: 1240,
    flagged: false,
    ...overrides,
  };
}

const rowOf = (said: Ping, country: string | null, now: number): InstanceRow => ({
  id: said.id,
  firstSeen: now,
  lastSeen: now,
  version: said.version,
  target: said.target,
  install: said.install,
  country,
  clients: said.clients,
  locales: said.locales,
  modules: said.modules,
  ...size(said),
  build: buildOf(said),
  flagged: false,
});

const done = Promise.resolve();

function memoryInstances(rows: Map<string, InstanceRow>): Omit<Store, 'daily' | 'record'> {
  const those = (chosen: (each: InstanceRow) => boolean) => [...rows.values()].filter(chosen);
  return {
    upsert(said, country, now) {
      const { firstSeen = now, flagged = false } = rows.get(said.id) ?? {};
      rows.set(said.id, { ...rowOf(said, country, now), firstSeen, flagged });
      return done;
    },
    has: (id) => Promise.resolve(rows.has(id)),
    all: () => Promise.resolve([...rows.values()]),
    flag(ids) {
      those(({ id }) => ids.includes(id)).forEach((each) =>
        rows.set(each.id, { ...each, flagged: true }),
      );
      return done;
    },
    prune(before) {
      those(({ lastSeen }) => lastSeen < before).forEach(({ id }) => rows.delete(id));
      return done;
    },
    forget(id) {
      rows.delete(id);
      return done;
    },
  };
}

/** A `Store` that keeps its rows in a Map, so the routes and the rules are
 * tested against real behaviour without a database. */
export function memoryStore(seed: InstanceRow[] = []): Store & { rows: Map<string, InstanceRow> } {
  const rows = new Map(seed.map((each) => [each.id, each]));
  const days = new Map<string, DailyRow>();
  return {
    rows,
    ...memoryInstances(rows),
    daily: () => Promise.resolve([...days.values()].sort((a, b) => a.day.localeCompare(b.day))),
    record(entry) {
      days.set(entry.day, entry);
      return done;
    },
  };
}

export function allow() {
  return { limit: () => Promise.resolve({ success: true }) };
}

export function deny() {
  return { limit: () => Promise.resolve({ success: false }) };
}
