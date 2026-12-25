import type { BandPage } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

interface BrowseCopy {
  count: MessageKey;
  empty: MessageKey;
  icon: IconName;
}

/** What each browse page of the library says of itself. */
export const BROWSE_COPY: Record<BandPage, BrowseCopy> = {
  movies: {
    count: 'browse.count.movies',
    empty: 'content.filmsEmpty',
    icon: 'movie',
  },
  shows: {
    count: 'browse.count.series',
    empty: 'content.seriesEmpty',
    icon: 'device-tv',
  },
};
