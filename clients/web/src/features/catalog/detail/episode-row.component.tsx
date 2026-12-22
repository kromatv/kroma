import { RequestStatusChip } from '@kromatv/admin';
import type { MediaItem } from '@kromatv/client/media';
import { titleRuntime } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, CheckboxFace, Focusable } from '@kromatv/ui/kit';
import { episodeRow, missingRow, ROW_GAP } from '#web/features/catalog/detail/episode-row-styles';
import { EpisodeButtons } from '#web/features/catalog/detail/seasons/episode-buttons.component';
import { episodeName } from '#web/features/catalog/detail/seasons/episode-name';
import { EpisodeStill } from '#web/features/catalog/detail/seasons/episode-still.component';
import { EpisodeText } from '#web/features/catalog/detail/seasons/episode-text.component';
import { gapFacts } from '#web/features/catalog/detail/seasons/gap-facts';
import { GapStill } from '#web/features/catalog/detail/seasons/gap-still.component';
import type { SeasonGap } from '#web/shared/lib/catalog/title-seasons';

type HeldRow = Readonly<{
  episode: MediaItem;
  progress: number | null;
  watched: boolean;
  onPlay: () => void;
  onToggleWatched: () => void;
}>;

/** An episode on disk. The whole row plays it, and the buttons at its end act
 * inside the row rather than as a second stop beside it. */
export function EpisodeRow({ episode, watched, progress, onPlay, onToggleWatched }: HeldRow) {
  const t = useT();
  const name = episodeName(episode);
  return (
    <Focusable sv={episodeRow} vars={{ watched }} label={name} onPress={onPlay}>
      {({ hovered }) => (
        <>
          <EpisodeStill episode={episode} watched={watched} progress={progress} hovered={hovered} />
          <EpisodeText
            name={`${episode.episode}. ${name}`}
            tone={watched ? 'white/55' : 'text'}
            facts={titleRuntime(t, episode)}
            overview={episode.metadata?.overview}
          />
          <EpisodeButtons episode={episode} watched={watched} onToggleWatched={onToggleWatched} />
        </>
      )}
    </Focusable>
  );
}

type Gap = Readonly<{ episode: number; listed: SeasonGap | null }>;

function useGapName({ episode, listed }: Gap): string {
  const t = useT();
  return listed?.title ? `${episode}. ${listed.title}` : t('content.episodeN', { n: episode });
}

function GapWords({ episode, listed, picked }: Gap & Readonly<{ picked: boolean }>) {
  const t = useT();
  const locale = useLocale();
  return (
    <>
      <GapStill episode={episode} still={listed?.stillUrl ?? null} />
      <EpisodeText
        name={useGapName({ episode, listed })}
        tone={picked ? 'text' : 'white/70'}
        facts={gapFacts({ t, locale }, listed)}
        overview={listed?.overview}
      />
    </>
  );
}

/** A gap in the season the viewer can ask for. The whole row is the toggle, so
 * picking three episodes is three presses and one request from the bar below;
 * a row already asked for shows its status instead. What the provider lists
 * for the episode (title, still, air date, synopsis, runtime) rides along once
 * enrichment has fetched the season. */
export function MissingEpisodeRow({
  pending,
  selected,
  onToggle,
  ...gap
}: Gap & Readonly<{ pending: boolean; selected: boolean; onToggle: () => void }>) {
  const name = useGapName(gap);
  if (pending) {
    return (
      <Box row align="center" gap={ROW_GAP} radius="xl" p={14} bg="white/1.5" border="white/5">
        <GapWords {...gap} picked={false} />
        <RequestStatusChip status="pending" variant="card" />
      </Box>
    );
  }
  return (
    <Focusable
      role="checkbox"
      checked={selected}
      sv={missingRow}
      vars={{ selected }}
      label={name}
      onPress={onToggle}
    >
      <GapWords {...gap} picked={selected} />
      <CheckboxFace checked={selected} />
    </Focusable>
  );
}
