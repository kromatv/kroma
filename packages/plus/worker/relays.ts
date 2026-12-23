import { dayOf, monthStart } from './calendar';
import type { Report } from './schemas';
import { type Limit, limitOf, standingOf } from './standing';
import type { Store } from './store';

/** Counts what a relay carried, and answers how fast each licence in it goes from now on. */
export async function settle(
  store: Store,
  { relay, report }: { relay: string; report: Report },
  now: number,
): Promise<Limit[]> {
  if (report.usage.length === 0) {
    return [];
  }
  await store.add(relay, report, { day: dayOf(report.ts), now });
  const licences = report.usage.map(({ lic }) => lic);
  const metered = await store.metered(licences, monthStart(now));
  const standings = new Map(
    metered.map(({ licence, usedBytes }) => [licence.id, standingOf(licence, { usedBytes, now })]),
  );
  return licences.map((lic) => limitOf(lic, standings.get(lic) ?? null));
}
