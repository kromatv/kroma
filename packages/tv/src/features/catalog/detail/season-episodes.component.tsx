import type { MediaItem, Season } from '@kromatv/client/media';
import { episodeTag } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Row, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import { EpisodeGrid } from '#tv/features/catalog/detail/episode-grid.component';
import { SeasonAbout } from '#tv/features/catalog/detail/season-about.component';
import { sectionLabel } from '#tv/features/catalog/detail/section-label';
import type { EpisodeProgress } from '#tv/features/catalog/detail/use-episode-progress.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useWatched } from '#tv/shared/providers/watched.component';

interface SeasonEpisodesProps {
  season: Season;
  showTitle: string;
  progress: EpisodeProgress;
  backdrop: string;
}

/** The season on screen: what it is about, how much of it was watched, then its
 * episodes. An episode with no still of its own takes the series' `backdrop`. */
export function SeasonEpisodes(page: Readonly<SeasonEpisodesProps>) {
  const { season, showTitle, progress, backdrop } = page;
  const { artwork } = useClient().media;
  const { go } = useNav();
  const watched = useWatched();
  const report = (episode: MediaItem) => {
    const title = [showTitle, episodeTag(episode)].filter(Boolean).join(' · ');
    go('report', { kind: 'episode', id: episode.id, title });
  };
  return (
    <Box mt={40} gap={18}>
      <SeasonAbout season={season} />
      <EpisodesHeader episodes={season.episodes} />
      <EpisodeGrid
        episodes={season.episodes}
        stillFor={(episode, width) => artwork.backdropFor(episode, width) ?? backdrop}
        isWatched={watched.has}
        progressOf={progress.of}
        onPlay={(item) => go('player', { item })}
        onToggleWatched={progress.toggleWatched}
        onReport={report}
      />
    </Box>
  );
}

function EpisodesHeader({ episodes }: Readonly<{ episodes: readonly MediaItem[] }>) {
  const caps = useStyles(sectionLabel);
  const s = useStyles(sDefinition);
  const t = useT();
  const { has } = useWatched();
  return (
    <Row gap={18} wrap>
      <Text style={caps.label} color="text/55">
        {t('content.episodesHeader')}
      </Text>
      <Text style={s.watched} color="text/34">
        {t('content.episodesWatched', {
          watched: episodes.filter((episode) => has(episode.id)).length,
          count: episodes.length,
        })}
      </Text>
    </Row>
  );
}

const sDefinition = styles({
  watched: { fontSize: textRoles.metaTv.size, fontWeight: '500' },
});
