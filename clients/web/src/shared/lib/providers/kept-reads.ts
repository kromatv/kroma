import { loadAccounts, loadSession } from '@kromatv/client/accounts';
import {
  holdKeptQueries,
  keepQueries,
  keptIn,
  type KeptQuery,
  keptQuery,
  type KeptScope,
  type KeptStore,
  restoreQueries,
} from '@kromatv/client/query';
import type { QueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { listen } from '#web/shared/lib/device/listen';
import { justStarted } from '#web/shared/lib/device/start-again';

const CACHE = 'kroma-kept-reads';
const MOST_KEPT = 200;
const RESTORE_WAIT_MS = 400;

const KeptRecord = z.array(
  z.object({ key: z.array(z.unknown()), data: z.unknown(), at: z.number() }),
);

/** The reads this browser keeps for the account in use, so its next visit draws
 *  before the server has answered. */
export interface KeptReads {
  /** True once the reads of the remembered account are back in the cache, false
   *  when this browser kept none, or when the app started again because something
   *  was out of date. */
  restored: Promise<boolean>;
  /** Forgets what was kept for every account no longer remembered here. */
  sweep(): Promise<void>;
}

const recordOf = (build: string, userId: string) => `/${encodeURIComponent(build)}/${userId}`;

const NOTHING_KEPT: KeptReads = {
  restored: Promise.resolve(false),
  sweep: () => Promise.resolve(),
};

const canKeep = () => Boolean(globalThis.window && globalThis.caches);

const openCache = () => caches.open(CACHE);

function recordInUse(build: string): string | null {
  const active = loadSession();
  return active && recordOf(build, active.user.id);
}

async function read(build: string): Promise<KeptQuery[] | null> {
  const record = recordInUse(build);
  const kept = record && (await (await openCache()).match(record));
  return kept ? KeptRecord.parse(await kept.json()) : null;
}

function newestReads(queryClient: QueryClient, scope: KeptScope): KeptQuery[] {
  return queryClient
    .getQueryCache()
    .getAll()
    .filter(keptIn(scope))
    .map(keptQuery)
    .sort((a, b) => b.at - a.at)
    .slice(0, MOST_KEPT);
}

const onLeaving = (listener: () => void) => listen(window, 'pagehide', listener);

function browserStore(build: string, reads: () => KeptQuery[]): KeptStore {
  let writing: Promise<unknown> = Promise.resolve();
  const save = () => {
    const record = recordInUse(build);
    if (record) {
      const kept = Response.json(reads());
      writing = writing
        .then(async () => (await openCache()).put(record, kept))
        .catch(() => undefined);
    }
  };
  return { save, onLeaving };
}

async function sweep(build: string): Promise<void> {
  const cache = await openCache();
  const remembered = new Set(loadAccounts().map(({ user }) => recordOf(build, user.id)));
  const records = await cache.keys();
  const gone = records.filter(({ url }) => !remembered.has(new URL(url).pathname));
  await Promise.all(gone.map((record) => cache.delete(record)));
}

async function restore(queryClient: QueryClient, build: string): Promise<boolean> {
  if (justStarted()) {
    return false;
  }
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), RESTORE_WAIT_MS));
  const kept = await Promise.race([read(build).catch(() => null), late]);
  if (!kept) {
    return false;
  }
  restoreQueries(queryClient, kept);
  return true;
}

/** Puts back what this browser kept for the account in use, then keeps every
 *  read in `scope` from here on. A record is only read by the `build` that wrote
 *  it: another one may draw answers of another shape. A page without a store of
 *  its own, as over plain http or on a server, keeps nothing. */
export function keepReads(queryClient: QueryClient, scope: KeptScope, build: string): KeptReads {
  if (!canKeep()) {
    return NOTHING_KEPT;
  }
  holdKeptQueries(queryClient, scope);
  const restored = restore(queryClient, build);
  void restored.then(() => {
    keepQueries(
      queryClient,
      scope,
      browserStore(build, () => newestReads(queryClient, scope)),
    );
    return sweep(build);
  });
  return { restored, sweep: () => sweep(build) };
}
