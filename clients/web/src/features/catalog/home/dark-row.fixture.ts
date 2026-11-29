import { CardSection } from '@kromatv/client/media';
import type { HomeSection } from '#web/features/catalog/home/entries';

export const DARK_ROW: HomeSection = CardSection.parse({
  id: 'row',
  title: 'A row',
  layout: 'rail',
  notes: {},
  items: [
    {
      type: 'show',
      show: {
        id: 's1',
        title: 'Dark',
        year: null,
        library: 'l1',
        video: null,
        addedAt: '2026-01-01T00:00:00Z',
        seasonCount: 1,
        episodeCount: 1,
      },
    },
  ],
});
