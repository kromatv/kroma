import type { DiscoverEpisode, DiscoverSeason } from '@kromatv/client/discovery';
import { sizedImageUrl } from '@kromatv/core';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { FadeImage } from '#mobile/components/fade-image.component';
import {
  type ChosenSeason,
  useChosenSeason,
} from '#mobile/components/title-page/chosen-season.hook';
import { SeasonMenu } from '#mobile/components/title-page/season-menu.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

const STILL_W = 480;

function EpisodeRow({ episode }: Readonly<{ episode: DiscoverEpisode }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const client = useClient();
  return (
    <Box style={s.episode}>
      <FadeImage
        uri={sizedImageUrl(client.media.artwork.resolve(episode.stillUrl), STILL_W)}
        seed={String(episode.episode)}
        radius={radius.sm}
        style={s.thumb}
      />
      <Box style={s.text}>
        <Text lines={2} style={s.title}>
          {`${episode.episode}. ${episode.title ?? t('requests.episodeUnnamed')}`}
        </Text>
        {episode.overview ? (
          <Text lines={2} style={s.overview}>
            {episode.overview}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

type SeasonsProps = Readonly<{ seasons: ChosenSeason<DiscoverSeason>; season: DiscoverSeason }>;

function SeasonHeader({ seasons, season }: SeasonsProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  const gutters = useGutters();
  return (
    <Box style={[s.seasonHeader, gutters.style]}>
      <SeasonMenu
        label={t('content.season', { number: season.season })}
        seasons={seasons.all.map((entry) => ({
          number: entry.season,
          label: t('content.season', { number: entry.season }),
          episodes: entry.episodeCount,
        }))}
        chosen={seasons.chosen}
        onChoose={seasons.choose}
      />
    </Box>
  );
}

function EpisodeList({ tmdbId, season }: Readonly<{ tmdbId: number; season: DiscoverSeason }>) {
  const s = useStyles(sDefinition);
  const client = useClient();
  const gutters = useGutters();
  const { data } = useQuery(client.query.discovery.season(tmdbId, season.season));
  return (
    <Box style={[s.list, gutters.style]}>
      {data?.episodes.map((episode) => (
        <EpisodeRow key={episode.episode} episode={episode} />
      ))}
    </Box>
  );
}

/** The episodes of a series outside the library, one season at a time, or
 *  nothing where the provider lists no season. */
export function DiscoverEpisodes({
  tmdbId,
  seasons: all,
}: Readonly<{ tmdbId: number; seasons: readonly DiscoverSeason[] }>) {
  const t = useT();
  const seasons = useChosenSeason(all);
  const { season } = seasons;
  if (!season) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.episodes')}</SectionTitle>
      <SeasonHeader seasons={seasons} season={season} />
      <EpisodeList tmdbId={tmdbId} season={season} />
    </Box>
  );
}

const sDefinition = styles({
  seasonHeader: { row: true, align: 'center', mb: spacing.sm },
  list: { gap: 4 },
  episode: { row: true, align: 'center', gap: 12, p: 8, mx: -8, radius: radius.md },
  thumb: { w: 128, h: 72 },
  text: { flex: true, gap: 3 },
  title: { ...type.body, shrink: 1, fontWeight: '600' },
  overview: { ...type.small, color: 'textMuted', lineHeight: 17, fontWeight: '400' },
});
