import { type Query, queryString } from '../../core/http/query';
import type { SectionLayoutRequest } from './sections';

/** What a client asks of the home beyond rails: the layouts it draws. Naming
 * none gets rails only, which is what every client drew before layouts existed. */
export interface HomeOptions {
  layouts?: readonly SectionLayoutRequest[];
}

/** How far the caller's clock is from UTC, in minutes. */
export const clock = (): Query => ({ utcOffset: 0 - new Date().getTimezoneOffset() });

/** What the home is asked for with. */
export const homeQuery = (opts?: HomeOptions): Query => ({
  layouts: opts?.layouts?.length ? opts.layouts.join(',') : undefined,
  ...clock(),
});

/** What the home is asked for with, as posters alone. */
export const homeCardsQuery = (opts?: HomeOptions): Query => ({
  view: 'card',
  ...homeQuery(opts),
});

/** The path `homeCards()` reads, for a page that asks before its app has loaded. */
export const homeCardsPath = (opts?: HomeOptions): string =>
  `/home${queryString(homeCardsQuery(opts))}`;
