import type { CastMember, Season, Show, ShowId, UpNext } from '@kromatv/client/media';
import { type ActionEntry, ageRatingOf } from '@kromatv/core';
import type { IconName } from '@kromatv/ui/kit';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { CastSection } from '#mobile/components/title-page/cast-section.component';
import type { ChosenSeason } from '#mobile/components/title-page/chosen-season.hook';
import { SeasonPanel } from '#mobile/components/title-page/season-panel.component';
import { ShowActions } from '#mobile/components/title-page/show-actions.component';
import { ShowColumns } from '#mobile/components/title-page/show-columns.component';
import { type SeenEpisodes, useShowPage } from '#mobile/components/title-page/show-page.hook';
import { TitleAbout } from '#mobile/components/title-page/title-about.component';
import { TitlePage } from '#mobile/components/title-page/title-page.component';
import { UpNextCard } from '#mobile/components/title-page/up-next-card.component';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';
import { titleLogo } from '#mobile/lib/title-logo';
import { ReadyToPlay } from '#mobile/player/ahead/ready-to-play.component';

type ShowPageProps = Readonly<{
  show: Show;
  seasons: ChosenSeason<Season>;
  seen: SeenEpisodes;
  upNext: UpNext | null | undefined;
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

function ShowInfo({ title, ...page }: ShowPageProps & Readonly<{ title: string }>) {
  const { show, upNext, seen, modules } = page;
  return (
    <>
      <ShowActions show={show} title={title} upNext={upNext} modules={modules} />
      {upNext ? (
        <UpNextCard next={upNext.item} progress={seen.progress.get(upNext.item.id)} />
      ) : null}
      <TitleAbout meta={show.metadata} />
    </>
  );
}

function castOf(show: Show, season: Season | undefined): CastMember[] {
  return show.metadata?.cast ?? season?.cast ?? [];
}

function ShowPage(page: ShowPageProps) {
  const { artwork } = useClient().media;
  const { show, seasons, seen } = page;
  const title = show.metadata?.title ?? show.title;
  return (
    <TitlePage
      art={artwork.backdropFor(show) ?? artwork.showPosterFor(show)}
      seed={show.id}
      clip={{ show: show.id }}
      title={title}
      logo={titleLogo(artwork, show)}
      meta={<ShowMeta show={show} />}
    >
      <ShowColumns
        info={<ShowInfo {...page} title={title} />}
        episodes={<SeasonPanel seasons={seasons} seen={seen} />}
      />
      <CastSection cast={castOf(show, seasons.season)} crew={show.metadata?.crew} mt={spacing.lg} />
    </TitlePage>
  );
}

/** A series: what plays next, then its episodes one season at a time. */
export function ShowScreen({ id }: Readonly<{ id: ShowId }>) {
  const { lookup, detail, ...page } = useShowPage(id);
  if (detail === undefined) {
    return <UnansweredPage lookup={lookup} />;
  }
  return (
    <>
      {page.upNext ? <ReadyToPlay id={page.upNext.item.id} /> : null}
      <ShowPage {...page} show={detail.show} />
    </>
  );
}
