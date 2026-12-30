import { type SeasonFeed, useSeasonFeed } from '@kromatv/app';
import type { CastMember, Season, Show, ShowId } from '@kromatv/client/media';
import { type ActionEntry, ageRatingOf } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import { type IconName, useGround } from '@kromatv/ui/kit';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { CastSection } from '#mobile/components/title-page/cast-section.component';
import type { ChosenSeason } from '#mobile/components/title-page/chosen-season.hook';
import { useFeedSkip } from '#mobile/components/title-page/feed-skip.hook';
import { SeasonPanel } from '#mobile/components/title-page/season-panel.component';
import { SeriesBody } from '#mobile/components/title-page/series-body.component';
import { ShowActions } from '#mobile/components/title-page/show-actions.component';
import { ShowColumns } from '#mobile/components/title-page/show-columns.component';
import { type SeenEpisodes, useShowPage } from '#mobile/components/title-page/show-page.hook';
import { TitleAbout } from '#mobile/components/title-page/title-about.component';
import { TitlePage } from '#mobile/components/title-page/title-page.component';
import type { NextEpisode } from '#mobile/components/title-page/up-next.hook';
import { UpNextCard, UpNextRoom } from '#mobile/components/title-page/up-next-card.component';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';
import { titleLogo } from '#mobile/lib/title-logo';
import { ReadyToPlay } from '#mobile/player/ahead/ready-to-play.component';

type ShowPageProps = Readonly<{
  show: Show;
  isAwaited: boolean;
  seasons: ChosenSeason<Season>;
  seen: SeenEpisodes;
  upNext: NextEpisode;
  modules: ActionEntry<IconName>[];
}>;

function ShowMeta({ show }: Readonly<{ show: Show }>) {
  const t = useT();
  return (
    <HeroMeta
      facts={[show.year, t('content.seasonCount', { count: show.seasonCount })]}
      rating={show.metadata?.rating}
      ageRating={ageRatingOf(show.metadata)}
      badge={show.video?.hdr ? 'HDR' : null}
    />
  );
}

function NextCard({ upNext, seen }: Pick<ShowPageProps, 'upNext' | 'seen'>) {
  const { next, isAwaited } = upNext;
  if (next) {
    return <UpNextCard next={next.item} progress={seen.progress.get(next.item.id)} />;
  }
  return isAwaited ? <UpNextRoom /> : null;
}

function ShowInfo({ title, ...page }: ShowPageProps & Readonly<{ title: string }>) {
  const { show, upNext, seen, modules } = page;
  return (
    <>
      <ShowActions show={show} title={title} upNext={upNext} modules={modules} />
      <NextCard upNext={upNext} seen={seen} />
      <TitleAbout meta={show.metadata} />
    </>
  );
}

function castOf(show: Show, season: Season | undefined): CastMember[] {
  return show.metadata?.cast ?? season?.cast ?? [];
}

type ShowBodyProps = ShowPageProps &
  Readonly<{ title: string; feed: SeasonFeed<Season> | null; onSkip: () => void }>;

function ShowBody({ title, feed, onSkip, ...page }: ShowBodyProps) {
  const { show, isAwaited, seasons, seen, upNext, modules } = page;
  const cast = castOf(show, seasons.season);
  if (feed) {
    const actions = <ShowActions show={show} title={title} upNext={upNext} modules={modules} />;
    return <SeriesBody {...page} {...{ feed, cast, actions, onSkip }} seasons={seasons.all} />;
  }
  return (
    <>
      <ShowColumns
        info={<ShowInfo {...page} title={title} />}
        episodes={<SeasonPanel seasons={seasons} seen={seen} isAwaited={isAwaited} />}
      />
      <CastSection cast={cast} crew={show.metadata?.crew} mt={spacing.lg} />
    </>
  );
}

const linesOf = ({ episodes }: Season) => episodes.length;

function useFeed({ seasons, upNext }: ShowPageProps) {
  const opensOn = upNext.next?.item.season;
  const feed = useSeasonFeed(seasons.all, { opensOn, linesOf });
  return useFlag('newTitlePages') ? feed : null;
}

function ShowPage(page: ShowPageProps) {
  const { artwork } = useClient().media;
  const ground = useGround();
  const { show } = page;
  const feed = useFeed(page);
  const { onSkip, ...ends } = useFeedSkip(feed);
  const title = show.metadata?.title ?? show.title;
  return (
    <TitlePage
      art={artwork.backdropFor(show) ?? artwork.showPosterFor(show)}
      seed={show.id}
      clip={{ show: show.id }}
      title={title}
      logo={titleLogo(artwork, show, ground)}
      meta={<ShowMeta show={show} />}
      {...ends}
    >
      <ShowBody {...page} title={title} feed={feed} onSkip={onSkip} />
    </TitlePage>
  );
}

/** A series: what plays next, then its episodes. */
export function ShowScreen({ id }: Readonly<{ id: ShowId }>) {
  const { lookup, detail, ...page } = useShowPage(id);
  if (detail === undefined) {
    return <UnansweredPage lookup={lookup} />;
  }
  const { next } = page.upNext;
  return (
    <>
      {next ? <ReadyToPlay id={next.item.id} /> : null}
      <ShowPage {...page} show={detail.show} />
    </>
  );
}
