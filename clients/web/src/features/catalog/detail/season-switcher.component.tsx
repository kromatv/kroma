import { posterColors, seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { classes, PosterCard, ringRoomBlock, styles, useStyles } from '@kromatv/ui/kit';

import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';

const SEASON_WIDTH = 132;

const sDefinition = styles({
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

/** A show's seasons as a row of posters, each under its own name when it has
 * one, the one on screen ringed. */
export function SeasonSwitcher({
  seasons,
  current,
  onPick,
}: Readonly<{ seasons: TitleSeason[]; current: number; onPick: OnPick }>) {
  const s = useStyles(sDefinition);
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
  const { title, number } = seasonTitle(t, { number: season.number, name: season.ownName });
  return (
    <PosterCard
      width={SEASON_WIDTH}
      title={title}
      overline={number ?? undefined}
      art={season.poster}
      tint={posterColors(String(season.number))}
      selected={selected}
      onPress={() => onPick(season.number)}
    />
  );
}
