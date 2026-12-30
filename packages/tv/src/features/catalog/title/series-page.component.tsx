import type { Show } from '@kromatv/client/media';
import { alikeShows, entryBackdrop, qualityBadgeForVideo } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, FocusSlot, gutter, styles, useFocusNav } from '@kromatv/ui/kit';
import { creditsOnScreen } from '#tv/features/catalog/detail/credits-on-screen';
import { EndsAtHint } from '#tv/features/catalog/detail/ends-at-hint.component';
import { LoadStatus } from '#tv/features/catalog/detail/load-status.component';
import { ShowActions } from '#tv/features/catalog/detail/show-actions.component';
import { episodeToPlay } from '#tv/features/catalog/detail/show-lines';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';
import { SECTION_LEAD } from '#tv/features/catalog/screen-style';
import { type HeldTitle, useTitleMenu } from '#tv/features/catalog/title-menu.hook';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { FilmAhead } from '#tv/shared/playback/film-ahead.component';
import { useConnection } from '#tv/shared/providers/connection';
import { STAGE_W } from '#tv/shared/stage';
import { AlikeSlides } from './alike-slides.component';
import { EpisodesStage } from './episodes-stage.component';
import { PeopleRow } from './people-row.component';
import { TitleFrame } from './title-frame.component';
import { TitleOpening } from './title-opening.component';
import { useSeriesPage } from './use-series-page.hook';

const s = styles({ status: { px: gutter.tv }, people: { pt: SECTION_LEAD } });

interface SeriesPartProps {
  show: Show;
  page: ShowDetailState;
}

interface OpeningProps extends SeriesPartProps {
  onPopupChange: (open: boolean) => void;
}

function Opening({ show, page, onPopupChange }: Readonly<OpeningProps>) {
  const t = useT();
  const { season, upNext } = page;
  const next = episodeToPlay(upNext, season);
  const actions = (
    <>
      <ShowActions show={show} season={season} next={next} onPopupChange={onPopupChange} />
      <EndsAtHint title={next?.item} />
    </>
  );

  return (
    <>
      <TitleOpening
        entry={{ type: 'show', show }}
        kind={t('content.series')}
        badge={qualityBadgeForVideo(show.video)}
        actions={actions}
      />
      <FilmAhead item={next?.item} />
    </>
  );
}

interface EpisodesProps extends SeriesPartProps {
  onHold: (title: HeldTitle) => void;
}

function Episodes({ show, page, onHold }: Readonly<EpisodesProps>) {
  const backdrop = entryBackdrop(useClient(), { type: 'show', show }, STAGE_W);
  if (page.season) {
    return <EpisodesStage show={show} page={page} backdrop={backdrop} onHold={onHold} />;
  }
  return (
    <Box style={s.status}>
      <LoadStatus {...page} />
    </Box>
  );
}

function Alike({ show, onHold }: Readonly<Omit<EpisodesProps, 'page'>>) {
  const alike = alikeShows(useConnection().shows, show);

  return alike.length > 0 ? (
    <AlikeSlides entries={alike.map((one) => ({ type: 'show', show: one }))} onHold={onHold} />
  ) : null;
}

/** The page of a series: its opening, its people, the episodes of all its seasons, then what is like
 *  it. */
export function TvSeriesPage() {
  const { show } = useParams('show');
  const page = useSeriesPage(show.id);
  const { onBack, onPopupChange } = usePopupBack(useNav().back);
  const held = useTitleMenu(onBack);
  useFocusNav({ onBack: held.onBack });

  return (
    <>
      <TitleFrame entry={{ type: 'show', show }} clip={{ show: show.id }}>
        <FocusSlot at={0}>
          <Opening show={show} page={page} onPopupChange={onPopupChange} />
        </FocusSlot>
        <FocusSlot at={1}>
          <Box style={s.people}>
            <PeopleRow {...creditsOnScreen(page)} />
          </Box>
        </FocusSlot>
        <FocusSlot at={2}>
          <Episodes show={show} page={page} onHold={held.open} />
        </FocusSlot>
        <FocusSlot at={3}>
          <Alike show={show} onHold={held.open} />
        </FocusSlot>
      </TitleFrame>
      {held.menu}
    </>
  );
}
