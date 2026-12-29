import type { MediaItem, Season } from '@kromatv/client/media';
import { episodeTag } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, FocusColumn, Row, styles, Text, typeSpec as textRoles } from '@kromatv/ui/kit';
import { EpisodeGrid } from '#tv/features/catalog/detail/episode-grid.component';
import { SeasonAbout } from '#tv/features/catalog/detail/season-about.component';
import { SeasonBanner } from '#tv/features/catalog/detail/season-banner.component';
import { sectionLabel } from '#tv/features/catalog/detail/section-label';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import type { EpisodeProgress } from '#tv/features/catalog/detail/use-episode-progress.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useWatched } from '#tv/shared/providers/watched.component';

interface SeasonEpisodesProps {
  season: Season;
  showTitle: string;
  progress: EpisodeProgress;
  backdrop: string;
}

/** The season on screen: its banner, what it is about, how much of it was watched, then its
 * episodes. An episode with no still of its own takes the series' `backdrop`. */
export function SeasonEpisodes(page: Readonly<SeasonEpisodesProps>) {
  const { season, showTitle, progress, backdrop } = page;
  const { artwork } = useClient().media;
  const opens = useEpisodeScreens(showTitle);
  const watched = useWatched();
  return (
    <Box mt={40}>
      <SeasonBanner url={season.bannerUrl} />
      <FocusColumn>
        <SeasonAbout season={season} showTitle={showTitle} />
      </FocusColumn>
      <Box gap={18}>
        <EpisodesHeader episodes={season.episodes} />
        <EpisodeGrid
          episodes={season.episodes}
          stillFor={(episode, width) => artwork.backdropFor(episode, width) ?? backdrop}
          isWatched={watched.has}
          progressOf={progress.of}
          onToggleWatched={progress.toggleWatched}
          {...opens}
        />
      </Box>
    </Box>
  );
}

/** The screens an episode's row opens. */
function useEpisodeScreens(showTitle: string) {
  const { go } = useNav();
  const nameOf = (episode: MediaItem) =>
    [showTitle, episodeTag(episode)].filter(Boolean).join(' · ');
  return {
    onPlay: usePlayTitle(),
    onReport: (item: MediaItem) =>
      go('report', { kind: 'episode', id: item.id, title: nameOf(item) }),
    onRead: (item: MediaItem) =>
      go('reading', {
        kicker: nameOf(item),
        title: item.episodeTitle ?? item.title,
        text: item.metadata?.overview ?? '',
      }),
  };
}

function EpisodesHeader({ episodes }: Readonly<{ episodes: readonly MediaItem[] }>) {
  const t = useT();
  const { has } = useWatched();
  return (
    <Row gap={18} wrap>
      <Text style={sectionLabel.label} color="text/55">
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

const s = styles({
  watched: { fontSize: textRoles.metaTv.size, fontWeight: '500' },
});
