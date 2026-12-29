import type { MediaCard, MediaItem } from '@kromatv/client/media';
import { entryBackdrop, qualityBadge, titleFacts, titleRuntime, tmdbIdOf } from '@kromatv/core';
import { previewedTitle, useT } from '@kromatv/ui';
import { Button, FocusSlot, useFocusNav } from '@kromatv/ui/kit';
import { CastRow } from '#tv/features/catalog/detail/cast-row.component';
import { TvDetailScaffold } from '#tv/features/catalog/detail/detail-scaffold.component';
import { EndsAtHint } from '#tv/features/catalog/detail/ends-at-hint.component';
import { SeriesButton, titleOverline } from '#tv/features/catalog/detail/series-button.component';
import { TitleActionRow } from '#tv/features/catalog/detail/title-action-row.component';
import { titleStory } from '#tv/features/catalog/detail/title-story';
import { TvAiSuggestRow } from '#tv/features/catalog/detail/tv-ai-suggest-row.component';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import { useFullItem, usePlayTitle } from '#tv/features/catalog/full-item';
import { OnceOpen } from '#tv/shared/navigation/once-open.component';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { FilmAhead } from '#tv/shared/playback/film-ahead.component';
import { STAGE_W } from '#tv/shared/stage';

interface FilmActionsProps {
  item: MediaCard;
  full: MediaItem | null;
  onPopupChange: (open: boolean) => void;
}

function FilmActions({ item, full, onPopupChange }: Readonly<FilmActionsProps>) {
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

function FilmCast({ full }: Readonly<Pick<FilmActionsProps, 'full'>>) {
  return (
    <OnceOpen>
      <CastRow cast={full?.metadata?.cast} crew={full?.metadata?.crew} />
    </OnceOpen>
  );
}

/** The page of a film, or of an episode opened on its own. It draws from the
 * catalogue card at once; the cast arrives with the full item. */
export function TvMovieDetail() {
  const { item } = useParams('movie');
  const t = useT();
  const client = useClient();
  const full = useFullItem(item);
  const { onBack, onPopupChange } = usePopupBack(useNav().back);
  useFocusNav({ onBack });

  return (
    <TvDetailScaffold
      id={item.id}
      clip={previewedTitle(item)}
      kind={titleOverline(t, item, full)}
      title={item.title}
      backdrop={entryBackdrop(client, { type: 'movie', item }, STAGE_W)}
      meta={titleFacts(t, item, titleRuntime(t, item))}
      badge={qualityBadge(item)}
      {...titleStory(item.metadata)}
      actions={<FilmActions item={item} full={full} onPopupChange={onPopupChange} />}
    >
      <FilmAhead item={full} />
      <EndsAtHint title={item} />
      <FocusSlot>
        <FilmCast full={full} />
      </FocusSlot>
      <FocusSlot>
        <TvAiSuggestRow id={item.id} />
      </FocusSlot>
    </TvDetailScaffold>
  );
}
