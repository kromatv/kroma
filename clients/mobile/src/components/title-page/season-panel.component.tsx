import { SeasonBanner } from '@kromatv/app';
import type { Season } from '@kromatv/client/media';
import { seasonLabel } from '@kromatv/core';
import { Box, styles, Text, typeSpec as textRoles } from '@kromatv/ui/kit';
import { StyleSheet } from 'react-native';
import { SeasonOverview } from '#mobile/components/season-overview.component';
import { EpisodeRow } from '#mobile/components/show-episodes.component';
import { Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters, useIsWide } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';
import type { ChosenSeason } from './chosen-season.hook';
import { SeasonDownload } from './season-download.component';
import { SeasonMenu } from './season-menu.component';
import type { SeenEpisodes } from './show-page.hook';

type SeasonsProps = Readonly<{ seasons: ChosenSeason<Season> }>;

function EpisodesTab() {
  const t = useT();
  const gutters = useGutters();
  return (
    <Box style={[s.tabs, useIsWide() ? s.tabsWide : gutters.style]}>
      <Box style={s.tab}>
        <Text style={s.tabText}>{t('content.episodes')}</Text>
      </Box>
    </Box>
  );
}

function SeasonHeader({ seasons, season }: SeasonsProps & Readonly<{ season: Season }>) {
  const t = useT();
  const gutters = useGutters();
  return (
    <Box style={[s.header, !useIsWide() && gutters.style]}>
      <SeasonMenu
        label={seasonLabel(t, season)}
        seasons={seasons.all.map((entry) => ({
          number: entry.number,
          label: seasonLabel(t, entry),
          episodes: entry.episodes.length,
        }))}
        chosen={seasons.chosen}
        onChoose={seasons.choose}
      />
      <SeasonDownload episodes={season.episodes} />
    </Box>
  );
}

type SeasonEpisodesProps = Readonly<{ season: Season; seen: SeenEpisodes }>;

function SeasonEpisodes({ season, seen }: SeasonEpisodesProps) {
  const gutters = useGutters();
  return (
    <Box style={[s.episodes, !useIsWide() && gutters.style]}>
      {season.bannerUrl ? (
        <Box mb={spacing.sm}>
          <SeasonBanner url={season.bannerUrl} />
        </Box>
      ) : null}
      <SeasonOverview season={season} />
      {season.episodes.map((episode) => (
        <EpisodeRow
          key={episode.id}
          episode={episode}
          progress={seen.progress.get(episode.id)}
          watched={seen.watched.has(episode.id)}
        />
      ))}
    </Box>
  );
}

type SeasonPanelProps = SeasonsProps & Readonly<{ seen: SeenEpisodes; isAwaited: boolean }>;

/** The episodes of a series, one season at a time, or nothing for a series
 *  with no season. `isAwaited` keeps their place while the server is asked for
 *  them. */
export function SeasonPanel({ seasons, seen, isAwaited }: SeasonPanelProps) {
  const { season } = seasons;
  if (!season && !isAwaited) {
    return null;
  }
  return (
    <>
      <EpisodesTab />
      {season ? <SeasonHeader seasons={seasons} season={season} /> : <Loading />}
      {season ? <SeasonEpisodes season={season} seen={seen} /> : null}
    </>
  );
}

const s = styles({
  tabs: {
    row: true,
    mt: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'border',
  },
  tabsWide: { mt: 0 },
  tab: { pb: 8, borderBottomWidth: 3, borderBottomColor: 'accent' },
  tabText: { ...type.section, fontSize: textRoles.body.size },
  header: { row: true, between: true, align: 'center', mt: spacing.md, mb: spacing.sm },
  episodes: { gap: 4 },
});
