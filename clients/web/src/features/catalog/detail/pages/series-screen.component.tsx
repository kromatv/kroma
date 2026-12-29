import { AlikeTitles, EpisodeNow, PeopleRail, TitleStory, useSeenShares } from '@kromatv/app';
import type { ItemId, MediaItem, Show } from '@kromatv/client/media';
import { Box, classes, styles, toast } from '@kromatv/ui/kit';
import { type RefObject, useEffect, useRef } from 'react';
import { useTitleCommands } from '#web/features/catalog/commands/use-title-commands.hook';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { DirectorsLine } from '#web/features/catalog/detail/hero/directors-line.component';
import { HeroFields } from '#web/features/catalog/detail/hero/hero-fields.component';
import { SeriesEpisodes } from '#web/features/catalog/detail/pages/series-episodes.component';
import { TitleOpening } from '#web/features/catalog/detail/pages/title-opening.component';
import { isOpen } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleDetailProps } from '#web/features/catalog/detail/title-detail.component';
import { usePlayTitle } from '#web/features/catalog/detail/use-play-title.hook';
import {
  type TitleRequestState,
  useTitleRequest,
} from '#web/features/catalog/detail/use-title-request.hook';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { page } from '#web/shared/ui';

const s = styles({ page: { minWidth: 0, pb: 80 }, facts: { mt: 40 } });

/** Who plays in the series, or in its first season that says. */
const castOf = ({ cast, seasons }: TitleView) =>
  cast.length > 0 ? cast : (seasons.find((season) => season.cast.length > 0)?.cast ?? []);

const askForAll = ({ view, requestAllSeasons }: TitleRequestState) =>
  view.canRequest && view.seasons.filter(isOpen).length > 1 ? requestAllSeasons : undefined;

function useRefusalSaid(refusal: string | null) {
  useEffect(() => {
    if (refusal) {
      toast({ message: refusal, icon: 'alert-triangle' });
    }
  }, [refusal]);
}

type LeadProps = Readonly<{ view: TitleView; next: MediaItem | undefined }>;

function StoryNextAndPeople({ view, next }: LeadProps) {
  const shareOf = useSeenShares();
  return (
    <div className={classes(page.gutter)}>
      <TitleStory tagline={view.tagline} overview={view.overview}>
        <DirectorsLine directors={view.directors} />
      </TitleStory>
      {next ? <EpisodeNow episode={next} share={shareOf(next.id)} /> : null}
      <PeopleRail cast={castOf(view)} crew={view.crew} />
    </div>
  );
}

type AlikeProps = Readonly<{
  view: TitleView;
  similar: readonly Show[];
  top: RefObject<HTMLDivElement | null>;
}>;

function Alike({ view, similar, top }: AlikeProps) {
  return (
    <div ref={top} tabIndex={-1} className={classes(page.gutter)}>
      <AlikeTitles entries={similar.map((show) => ({ type: 'show', show }))} />
      <Box style={s.facts}>
        <HeroFields {...view} />
      </Box>
    </div>
  );
}

const show = ({ current }: RefObject<HTMLElement | null>) => {
  current?.scrollIntoView();
  current?.focus({ preventScroll: true });
};

type EpisodesProps = Readonly<
  Pick<TitleDetailProps, 'season'> & {
    request: TitleRequestState;
    next: MediaItem | undefined;
    similar: readonly Show[];
    onPlay: (id: ItemId) => void;
  }
>;

function EpisodesAndAlike({ season, request, next, similar, onPlay }: EpisodesProps) {
  const alike = useRef<HTMLDivElement>(null);
  return (
    <>
      <SeriesEpisodes
        key={season}
        request={request}
        opensOn={season ?? next?.season ?? null}
        onPlay={onPlay}
        onSkip={similar.length > 0 ? () => show(alike) : null}
      />
      <Alike view={request.view} similar={similar} top={alike} />
    </>
  );
}

interface SeriesScreenProps extends Omit<TitleDetailProps, 'similar'> {
  similar: readonly Show[];
}

/** The page of a series on the server: its story, the episode it goes on with, who plays in it, all
 *  its episodes, then what is like it. */
export function SeriesScreen(props: Readonly<SeriesScreenProps>) {
  const { initial, season, similar, together, ahead: Ahead } = props;
  const request = useTitleRequest(initial);
  const play = usePlayTitle();
  const { view, busy, error, onRequestClick } = request;
  const next = heldTitle(view)?.playable;
  useTitleCommands(view, play);
  useRefusalSaid(error);
  return (
    <main className={classes(s.page)}>
      <TitleOpening
        view={view}
        busy={busy}
        onPlay={play}
        onRequest={onRequestClick}
        onRequestAll={askForAll(request)}
        together={together}
      />
      <StoryNextAndPeople view={view} next={next} />
      <EpisodesAndAlike {...{ season, request, next, similar }} onPlay={play} />
      {next && Ahead ? <Ahead key={next.id} id={next.id} /> : null}
    </main>
  );
}
