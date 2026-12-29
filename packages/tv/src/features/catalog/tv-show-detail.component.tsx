import { entryBackdrop, qualityBadgeForVideo } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useFocusNav } from '@kromatv/ui/kit';
import { TvDetailScaffold } from '#tv/features/catalog/detail/detail-scaffold.component';
import { EndsAtHint } from '#tv/features/catalog/detail/ends-at-hint.component';
import { ShowActions } from '#tv/features/catalog/detail/show-actions.component';
import { episodeToPlay, showLine } from '#tv/features/catalog/detail/show-lines';
import { ShowSeasons } from '#tv/features/catalog/detail/show-seasons.component';
import { titleStory } from '#tv/features/catalog/detail/title-story';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import { useShowDetail } from '#tv/features/catalog/detail/use-show-detail.hook';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { FilmAhead } from '#tv/shared/playback/film-ahead.component';
import { STAGE_W } from '#tv/shared/stage';

export function TvShowDetail() {
  const { show } = useParams('show');
  const t = useT();
  const client = useClient();
  const page = useShowDetail(show.id);
  const { onBack, onPopupChange } = usePopupBack(useNav().back);
  useFocusNav({ onBack });

  const backdrop = entryBackdrop(client, { type: 'show', show }, STAGE_W);
  const next = episodeToPlay(page.upNext, page.season);

  return (
    <TvDetailScaffold
      id={show.id}
      clip={{ show: show.id }}
      kind={t('content.series')}
      title={show.title}
      backdrop={backdrop}
      meta={showLine(t, show)}
      badge={qualityBadgeForVideo(show.video)}
      {...titleStory(show.metadata)}
      actions={
        <ShowActions show={show} season={page.season} next={next} onPopupChange={onPopupChange} />
      }
    >
      <FilmAhead item={next?.item} />
      <EndsAtHint title={next?.item} />
      <ShowSeasons show={show} page={page} backdrop={backdrop} />
    </TvDetailScaffold>
  );
}
