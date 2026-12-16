import { RequestKind } from '@kromatv/client/requests';
import { z } from 'zod';

const MonitoringTitle = z.object({
  kind: RequestKind,
  tmdbId: z.coerce.number().int().positive(),
});

/** A title the library may follow, by its kind and TMDB id. */
export type MonitoringTitle = z.infer<typeof MonitoringTitle>;

const LinkedTitle = MonitoringTitle.nullable().catch(null);

/** The title a link to its monitoring page names, or null when the link names
 *  no kind or no TMDB id. */
export function monitoringTitleOf(params: unknown): MonitoringTitle | null {
  return LinkedTitle.parse(params);
}
