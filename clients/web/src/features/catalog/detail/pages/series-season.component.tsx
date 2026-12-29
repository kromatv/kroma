import { RequestStatusChip } from '@kromatv/admin';
import { SeasonBanner } from '@kromatv/app';
import type { ItemId } from '@kromatv/client/media';
import { seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, classes, styles, Text } from '@kromatv/ui/kit';
import { episodesLabel, isPartial } from '#web/features/catalog/detail/seasons/season-card';
import { EpisodeRows } from '#web/features/catalog/detail/seasons/season-episodes.component';
import { isOpen, seasonRows } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { page } from '#web/shared/ui';

const s = styles({
  head: { row: true, wrap: true, align: 'flex-start', justify: 'space-between', gap: 16, mb: 20 },
  words: { gap: 6, maxW: 760, shrink: 1 },
});

type Asked = Readonly<{ season: TitleSeason; request: TitleRequestState }>;

function SeasonAsk({ season, request }: Asked) {
  const t = useT();
  const { number, episodeCount, episodesAvailable } = season;
  if (!request.view.canRequest || season.available) {
    return null;
  }
  if (!isOpen(season)) {
    return <RequestStatusChip status="pending" variant="row" />;
  }
  return (
    <Button
      variant="glass"
      size="sm"
      icon="plus"
      label={
        isPartial(season)
          ? t('requests.askForMissing', { count: episodeCount - episodesAvailable })
          : t('requests.askForSeason', { number })
      }
      onPress={() => request.requestSeason(number)}
      disabled={request.busy}
    />
  );
}

function SeasonWords({ season }: Pick<Asked, 'season'>) {
  const t = useT();
  const { title, number } = seasonTitle(t, { number: season.number, name: season.ownName });
  return (
    <Box style={s.words}>
      {number ? (
        <Text variant="label" color="textMuted">
          {number}
        </Text>
      ) : null}
      <h3>
        <Text variant="heading">{title}</Text>
      </h3>
      <Text variant="meta" color="textMuted">
        {season.episodesAvailable === 0 && season.episodeCount > 0
          ? `${episodesLabel(t, season)} · ${t('content.seasonNotHere')}`
          : episodesLabel(t, season)}
      </Text>
      {season.overview ? <Text variant="body">{season.overview}</Text> : null}
    </Box>
  );
}

type SeriesSeasonProps = Asked & Readonly<{ banner: string | null; onPlay: (id: ItemId) => void }>;

/** One season in the list of a series: its name, how much of it is here, the button that asks for
 *  the rest, then its episodes. */
export function SeriesSeason({ season, request, banner, onPlay }: SeriesSeasonProps) {
  const { canRequest } = request.view;
  return (
    <section>
      <div className={classes(page.gutter)}>
        <Box style={s.head}>
          <SeasonWords season={season} />
          <SeasonAsk season={season} request={request} />
        </Box>
        {banner ? (
          <Box mb={20}>
            <SeasonBanner url={banner} />
          </Box>
        ) : null}
      </div>
      <EpisodeRows
        season={season}
        rows={seasonRows({ season, canRequest })}
        request={request}
        onPlay={onPlay}
      />
    </section>
  );
}
