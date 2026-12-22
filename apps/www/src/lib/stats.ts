import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';

const Counted = z.array(z.object({ key: z.string(), n: z.number() }));

/** What `stats.kroma.tv/v1/stats` publishes. Aggregates only: the collector has
 * no route that returns a row. */
export const Stats = z.object({
  instances: z.number(),
  settling: z.number().optional(),
  // Optional, because the collector is deployed by hand and the site by CI: a
  // page that hard-required this would go blank for the window between them.
  reports: z
    .object({
      usage: z.number(),
      statistics: z.number(),
      sizes: z.number().optional(),
      builds: z.number().optional(),
    })
    .optional(),
  clients: z.object({
    tv: z.number(),
    mobile: z.number(),
    desktop: z.number(),
    total: z.number(),
  }),
  // Null from the collector until two servers report a size.
  sizes: z.object({ users: z.number(), titles: z.number() }).nullable().optional(),
  located: z.object({ servers: z.number(), countries: z.number() }).optional(),
  versions: Counted,
  platforms: Counted,
  installs: Counted,
  builds: Counted.optional(),
  countries: Counted,
  locales: Counted,
  modules: Counted,
  history: z.array(
    z.object({
      day: z.string(),
      instances: z.number(),
      clients: z.number(),
      users: z.number().nullable().optional(),
      titles: z.number().nullable().optional(),
    }),
  ),
  updatedAt: z.number(),
});
export type Stats = z.infer<typeof Stats>;

/** What the collector publishes now. */
export function fetchStats(signal?: AbortSignal): Promise<Stats> {
  return fetchJson(`${site.statsUrl}/v1/stats`, { schema: Stats, signal });
}
