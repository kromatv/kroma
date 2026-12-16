import { ageRatingOf, formatRuntime, genreLabels, qualityBadge, tmdbIdOf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button, FocusSlot, useFocusNav } from '@kromatv/ui/kit';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { TvDetailScaffold } from '#tv/features/catalog/detail/detail-scaffold.component';
import { CastRow, EndsAtHint } from '#tv/features/catalog/detail/parts.component';
import { TitleActionRow } from '#tv/features/catalog/detail/title-action-row.component';
import { TvAiSuggestRow } from '#tv/features/catalog/detail/tv-ai-suggest-row.component';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import { useFullItem, usePlayTitle } from '#tv/features/catalog/full-item';

/** Film detail backdrop, synopsis, metadata, a Lecture button, my-list, an
 * "ends at" hint and the cast. The page draws from the catalogue card at once;
 * the cast arrives with the full item. */
// The backdrop fills the stage and no more: the original is several times
// this on a modern release.
const STAGE_W = 1920;

export function TvMovieDetail() {
  const nav = useNav();
  const { item } = useParams('movie');
  const full = useFullItem(item);
  const play = usePlayTitle();
  const client = useClient();
  const t = useT();
  const back = usePopupBack(nav.back);
  useFocusNav({ onBack: back.onBack });

  const meta = item.metadata;
  const metaLong = [
    item.year ? String(item.year) : null,
    formatRuntime(t, item.durationMs),
    genreLabels(t, meta)[0],
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <TvDetailScaffold
      id={item.id}
      kind={t('content.film')}
      title={item.title}
      backdrop={
        client.media.artwork.backdropFor(item, STAGE_W) ??
        client.media.artwork.posterFor(item, STAGE_W)
      }
      rating={meta?.rating}
      ageRating={ageRatingOf(meta)}
      meta={metaLong}
      badge={qualityBadge(item)}
      overview={meta?.overview}
      // The action row: Left and Right move between the buttons. It belongs to
      // the header rather than to the rows below it, which is why the scaffold
      // takes it as a prop (see TvDetailScaffold).
      actions={
        <TitleActionRow
          onPopupChange={back.onPopupChange}
          id={item.id}
          trailer={{ kind: 'movie', tmdbId: tmdbIdOf(meta?.tmdbId), title: item.title }}
          onReport={() => nav.go('report', { kind: 'movie', id: item.id, title: item.title })}
        >
          <Button
            size="lg"
            autoFocus
            icon="player-play-filled"
            label={t('player.play')}
            onPress={() => play(full ?? item)}
          />
        </TitleActionRow>
      }
    >
      <EndsAtHint runtimeMs={item.durationMs} />
      <FocusSlot>
        <CastRow cast={full?.metadata?.cast} crew={full?.metadata?.crew} />
      </FocusSlot>
      <FocusSlot>
        <TvAiSuggestRow id={item.id} />
      </FocusSlot>
    </TvDetailScaffold>
  );
}
