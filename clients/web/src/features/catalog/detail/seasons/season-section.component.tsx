import { SeasonBanner } from '@kromatv/app';
import type { ItemId } from '@kromatv/client/media';
import { Box, classes, styles } from '@kromatv/ui/kit';
import { CastRail } from '#web/features/catalog/detail/rails/cast-rail.component';
import { SeasonAbout } from '#web/features/catalog/detail/season-about.component';
import { SeasonSwitcher } from '#web/features/catalog/detail/season-switcher.component';
import { RequestBar } from '#web/features/catalog/detail/seasons/request-bar.component';
import { SeasonEpisodes } from '#web/features/catalog/detail/seasons/season-episodes.component';
import { SeasonHeading } from '#web/features/catalog/detail/seasons/season-heading.component';
import { SeasonRequestCard } from '#web/features/catalog/detail/seasons/season-request-card.component';
import { seasonRows } from '#web/features/catalog/detail/seasons/season-rows';
import { useShownSeason } from '#web/features/catalog/detail/seasons/use-shown-season.hook';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import { EPISODES_ANCHOR } from '#web/shared/lib/catalog/show-search';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { page } from '#web/shared/ui';

const s = styles({ section: { mt: 40 } });

type Props = Readonly<{ request: TitleRequestState; onPlay: (id: ItemId) => void }>;

function SeasonContent({ season, request, onPlay }: Props & Readonly<{ season: TitleSeason }>) {
  const { canRequest } = request.view;
  const rows = seasonRows({ season, canRequest });
  if (rows.length > 0) {
    return <SeasonEpisodes season={season} rows={rows} request={request} onPlay={onPlay} />;
  }
  return (
    <Box mt={16}>
      <SeasonRequestCard
        season={season}
        canRequest={canRequest}
        onPick={() => request.requestSeason(season.number)}
      />
    </Box>
  );
}

function BannerBand({ url }: Readonly<{ url: string }>) {
  return (
    <div className={classes(page.gutter)}>
      <Box mt={16}>
        <SeasonBanner url={url} />
      </Box>
    </div>
  );
}

/** A show's seasons, one on screen at a time: what it has plays and what it
 * lacks can be asked for, from the same list. */
export function SeasonSection({
  openOn,
  request,
  onPlay,
}: Props & Readonly<{ openOn: number | undefined }>) {
  const { seasons, cast, crew } = request.view;
  const { season, pick } = useShownSeason(request.view, {
    openOn,
    onLeave: request.clearSelection,
  });
  if (!season) {
    return null;
  }
  return (
    <section id={EPISODES_ANCHOR} className={classes(s.section)}>
      <SeasonHeading season={season} request={request} />
      {seasons.length > 1 ? (
        <Box mb={8}>
          <SeasonSwitcher seasons={seasons} current={season.number} onPick={pick} />
        </Box>
      ) : null}
      {season.bannerUrl ? <BannerBand url={season.bannerUrl} /> : null}
      <SeasonAbout season={season} />
      <SeasonContent season={season} request={request} onPlay={onPlay} />
      <CastRail cast={season.cast.length > 0 ? season.cast : cast} crew={crew} />
      <RequestBar request={request} />
    </section>
  );
}
