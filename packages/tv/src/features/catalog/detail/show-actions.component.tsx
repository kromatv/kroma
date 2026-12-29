import type { Season, Show, UpNext } from '@kromatv/client/media';
import { episodeTag, tmdbIdOf } from '@kromatv/core';
import { useT, useThemeAudio } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { showPlayLabel } from '#tv/features/catalog/detail/show-lines';
import { themeEntry } from '#tv/features/catalog/detail/theme-entry';
import { TitleActionRow } from '#tv/features/catalog/detail/title-action-row.component';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { useClient, useNav } from '#tv/shared/navigation/router';

interface ShowActionsProps {
  show: Show;
  season: Season | null;
  next: UpNext | null;
  onPopupChange: (open: boolean) => void;
}

const reportChoices = (season: Season | null) =>
  (season?.episodes ?? []).map((episode) => ({
    id: episode.id,
    label: episodeTag(episode) || (episode.episodeTitle ?? episode.title),
  }));

/** The action row of a series page. Its play button takes the focus as the page
 * opens and is never disabled: until `next` is known, a press does nothing. */
export function ShowActions({ show, season, next, onPopupChange }: Readonly<ShowActionsProps>) {
  const t = useT();
  const nav = useNav();
  const play = usePlayTitle();
  const { id, title, metadata } = show;
  const theme = useThemeAudio(useClient().media.artwork.themeFor(show));
  const report = () =>
    nav.go('report', { kind: 'show', id, title, episodes: reportChoices(season) });

  return (
    <TitleActionRow
      onPopupChange={onPopupChange}
      id={id}
      trailer={{ kind: 'tv', tmdbId: tmdbIdOf(metadata?.tmdbId), title }}
      extras={[themeEntry(t, theme)]}
      onReport={report}
    >
      <Button
        size="tv"
        autoFocus
        icon="player-play-filled"
        label={showPlayLabel(t, next)}
        onPress={() => next && play(next.item)}
      />
    </TitleActionRow>
  );
}
