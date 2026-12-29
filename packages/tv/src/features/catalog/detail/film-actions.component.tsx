import type { MediaCard, MediaItem } from '@kromatv/client/media';
import { tmdbIdOf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { SeriesButton } from '#tv/features/catalog/detail/series-button.component';
import { TitleActionRow } from '#tv/features/catalog/detail/title-action-row.component';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { useNav } from '#tv/shared/navigation/router';

interface FilmActionsProps {
  item: MediaCard;
  full: MediaItem | null;
  onPopupChange: (open: boolean) => void;
}

/** The action row of a film's page, or of an episode's, which also leads to its series. */
export function FilmActions({ item, full, onPopupChange }: Readonly<FilmActionsProps>) {
  const t = useT();
  const nav = useNav();
  const play = usePlayTitle();
  const { id, title, metadata } = item;
  return (
    <TitleActionRow
      onPopupChange={onPopupChange}
      id={id}
      trailer={{ kind: 'movie', tmdbId: tmdbIdOf(metadata?.tmdbId), title }}
      onReport={() => nav.go('report', { kind: 'movie', id, title })}
    >
      <Button
        size="tv"
        autoFocus
        icon="player-play-filled"
        label={t('player.play')}
        onPress={() => play(full ?? item)}
      />
      <SeriesButton item={item} />
    </TitleActionRow>
  );
}
