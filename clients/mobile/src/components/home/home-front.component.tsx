import { HeroCarousel, HomeOpening } from '@kromatv/app';
import type { ContinueItem } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { Box, styles } from '@kromatv/ui/kit';
import { HomeFilterChips } from '#mobile/components/home-filter-chips.component';
import { usePinnedRoom } from '#mobile/components/pinned-top.component';
import type { TitleFilter } from '#mobile/lib/home-filter';
import type { HomeRow } from '#mobile/lib/home-sections';

interface HomeFrontProps {
  hero: Pick<HomeRow, 'title' | 'entries'> | null;
  resumable: readonly ContinueItem[];
  filter: TitleFilter;
  onFilter: (next: TitleFilter) => void;
}

/** The top of the home: its filter, over the pictures it opens on or above them. */
export function HomeFront({ hero, resumable, ...filter }: Readonly<HomeFrontProps>) {
  const top = usePinnedRoom();
  const opens = useFlag('newLayouts') && hero !== null;

  if (opens) {
    return (
      <Box>
        <HomeOpening {...hero} resumable={resumable} head={top} />
        <Box style={s.over} top={top}>
          <HomeFilterChips {...filter} variant="scrim" />
        </Box>
      </Box>
    );
  }
  return (
    <Box pt={top}>
      <HomeFilterChips {...filter} variant="outline" />
      {hero ? <HeroCarousel {...hero} resumable={resumable} /> : null}
    </Box>
  );
}

const s = styles({ over: { absolute: true, start: 0, end: 0 } });
