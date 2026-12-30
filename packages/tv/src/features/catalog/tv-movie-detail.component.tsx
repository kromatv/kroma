import type { MediaItem } from '@kromatv/client/media';
import { entryBackdrop, qualityBadge, titleFacts, titleRuntime } from '@kromatv/core';
import { previewedTitle, useT } from '@kromatv/ui';
import { FocusSlot, useFocusNav } from '@kromatv/ui/kit';
import { CastRow } from '#tv/features/catalog/detail/cast-row.component';
import { TvDetailScaffold } from '#tv/features/catalog/detail/detail-scaffold.component';
import { EndsAtHint } from '#tv/features/catalog/detail/ends-at-hint.component';
import { FilmActions } from '#tv/features/catalog/detail/film-actions.component';
import { titleOverline } from '#tv/features/catalog/detail/series-button.component';
import { titleStory } from '#tv/features/catalog/detail/title-story';
import { TvAiSuggestRow } from '#tv/features/catalog/detail/tv-ai-suggest-row.component';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import { useFullItem } from '#tv/features/catalog/full-item';
import { OnceOpen } from '#tv/shared/navigation/once-open.component';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { FilmAhead } from '#tv/shared/playback/film-ahead.component';
import { STAGE_W } from '#tv/shared/stage';

function FilmCast({ metadata }: Readonly<{ metadata: MediaItem['metadata'] | undefined }>) {
  return (
    <OnceOpen>
      <CastRow cast={metadata?.cast} crew={metadata?.crew} />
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
      <FocusSlot at={1}>
        <FilmCast metadata={full?.metadata} />
      </FocusSlot>
      <FocusSlot at={2}>
        <TvAiSuggestRow id={item.id} />
      </FocusSlot>
    </TvDetailScaffold>
  );
}
