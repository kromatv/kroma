import { posterColors, seasonCaption } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { classes, PosterCard, ringRoomBlock, styles } from '@kromatv/ui/kit';

import { episodesLabel } from '#web/features/catalog/detail/seasons/season-card';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';

const SEASON_WIDTH = 132;

const s = styles({
  seasonScroller: {
    paddingStart: 'var(--gutter-web)',
    paddingEnd: 'var(--gutter-web)',
    ...ringRoomBlock(),
    display: 'flex',
    gap: 16,
    overflowX: 'auto',
    scrollbarWidth: 'none',
  },
});

type OnPick = (n: number) => void;

/** A show's seasons as a row of posters, each named under its art with its
 * number and episode count, the one on screen ringed. */
export function SeasonSwitcher({
  seasons,
  current,
  onPick,
}: Readonly<{ seasons: TitleSeason[]; current: number; onPick: OnPick }>) {
  return (
    <div className={classes(s.seasonScroller)}>
      {seasons.map((one) => (
        <SeasonPoster
          key={one.number}
          season={one}
          selected={one.number === current}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

function SeasonPoster({
  season,
  selected,
  onPick,
}: Readonly<{ season: TitleSeason; selected: boolean; onPick: OnPick }>) {
  const t = useT();
  const words = { number: season.number, name: season.ownName };
  return (
    <PosterCard
      width={SEASON_WIDTH}
      {...seasonCaption(t, words, episodesLabel(t, season))}
      caption="under"
      art={season.poster}
      tint={posterColors(String(season.number))}
      selected={selected}
      onPress={() => onPick(season.number)}
    />
  );
}
