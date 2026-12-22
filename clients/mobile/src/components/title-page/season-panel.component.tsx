import type { Season } from '@kromatv/client/media';
import { seasonLabel } from '@kromatv/core';
import { Box, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import { StyleSheet } from 'react-native';
import { SeasonOverview } from '#mobile/components/season-overview.component';
import { EpisodeRow } from '#mobile/components/show-episodes.component';
import { useT } from '#mobile/lib/i18n';
import { useGutters, useIsWide } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';
import type { ChosenSeason } from './chosen-season.hook';
import { SeasonDownload } from './season-download.component';
import { SeasonMenu } from './season-menu.component';
import type { SeenEpisodes } from './show-page.hook';

type SeasonsProps = Readonly<{ seasons: ChosenSeason<Season> }>;

function EpisodesTab() {
  const s = useStyles(sDefinition);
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
  const s = useStyles(sDefinition);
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

/** The episodes of a series, one season at a time, or nothing for a series
 *  with no season. */
export function SeasonPanel({ seasons, seen }: SeasonsProps & Readonly<{ seen: SeenEpisodes }>) {
  const s = useStyles(sDefinition);
  const gutters = useGutters();
  const wide = useIsWide();
  const { season } = seasons;
  if (!season) {
    return null;
  }
  return (
    <>
      <EpisodesTab />
      <SeasonHeader seasons={seasons} season={season} />
      <Box style={[s.episodes, !wide && gutters.style]}>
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
    </>
  );
}

const sDefinition = styles({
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
