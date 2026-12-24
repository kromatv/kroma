import { aggregate } from './aggregate';
import { burstIds, dayOf } from './integrity';
import type { Store } from './store';

const DAY = 86_400;

// Raw rows outlive the published window by this much, then go.
const RETAIN_DAYS = 90;

/**
 * The nightly sweep: flag whatever arrived as an identical crowd, write the
 * day's published numbers down so they survive pruning, then forget the rows
 * nobody has heard from in a season.
 */
export async function sweep(store: Store, now: number): Promise<void> {
  await store.flag(burstIds(await store.all(), now));
  const counts = aggregate(await store.all(), [], now);
  await store.record({
    day: dayOf(now),
    instances: counts.instances,
    clients: counts.clients.total,
    users: counts.sizes?.users ?? null,
    titles: counts.sizes?.titles ?? null,
  });
  await store.prune(now - RETAIN_DAYS * DAY);
}
