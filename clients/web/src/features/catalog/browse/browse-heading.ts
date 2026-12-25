import type { BandPage } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';

/** What each browse page of the library is called. Apart from its other words,
 * which the first screen would then load. */
export const BROWSE_HEADING: Record<BandPage, MessageKey> = {
  movies: 'nav.films',
  shows: 'nav.series',
};
