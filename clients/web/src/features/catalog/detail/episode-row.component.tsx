import { RequestStatusChip } from '@kromatv/admin';
import type { MediaItem } from '@kromatv/client/media';
import { titleRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';
import { Box, CheckboxFace, Focusable } from '@kromatv/ui/kit';
import {
  episodeRow,
  episodeRowStyles,
  missingRow,
} from '#web/features/catalog/detail/episode-row-styles';
import { EpisodeButtons } from '#web/features/catalog/detail/seasons/episode-buttons.component';
import { episodeName } from '#web/features/catalog/detail/seasons/episode-name';
import { EpisodeStill } from '#web/features/catalog/detail/seasons/episode-still.component';
import { EpisodeText } from '#web/features/catalog/detail/seasons/episode-text.component';
import { gapFacts, type Reader } from '#web/features/catalog/detail/seasons/gap-facts';
import { GapStill } from '#web/features/catalog/detail/seasons/gap-still.component';
import type { SeasonGap } from '#web/shared/lib/catalog/title-seasons';

type HeldRow = Readonly<{
  episode: MediaItem;
  progress: number | null;
  watched: boolean;
  onPlay: () => void;
  onToggleWatched: () => void;
}>;

const numbered = (t: Translate, episode: number | null) =>
  episode === null ? '' : t('content.episodeN', { n: episode });

/** An episode on disk. The whole row plays it. The buttons at its end lie over the row and not in
 * it: a screen reader finds nothing inside a button. */
export function EpisodeRow({ episode, watched, progress, onPlay, onToggleWatched }: HeldRow) {
  const t = useT();
  const name = episodeName(episode);
  const facts = [numbered(t, episode.episode), titleRuntime(t, episode)].filter(Boolean);
  return (
    <Box>
      <Focusable
        sv={episodeRow}
        vars={{ watched }}
        label={[name, ...facts, ...(watched ? [t('content.watched')] : [])].join(', ')}
        onPress={onPlay}
      >
        <EpisodeStill episode={episode} watched={watched} progress={progress} />
        <EpisodeText
          name={name}
          tone={watched ? 'white/55' : 'text'}
          facts={facts.join(' · ')}
          overview={episode.metadata?.overview}
        />
        <Box style={episodeRowStyles.room} />
      </Focusable>
      <Box style={episodeRowStyles.buttons}>
        <EpisodeButtons episode={episode} watched={watched} onToggleWatched={onToggleWatched} />
      </Box>
    </Box>
  );
}

type Gap = Readonly<{ episode: number; listed: SeasonGap | null }>;

const gapName = (t: Translate, { episode, listed }: Gap): string =>
  listed?.title ?? t('content.episodeN', { n: episode });

/** Which episode it is, for one that goes by a title of its own. */
const gapPlace = (t: Translate, { episode, listed }: Gap): string[] =>
  listed?.title ? [t('content.episodeN', { n: episode })] : [];

const gapLines = (reader: Reader, gap: Gap): string =>
  [...gapPlace(reader.t, gap), gapFacts(reader, gap.listed)].filter(Boolean).join(' · ');

function GapWords({ episode, listed, picked }: Gap & Readonly<{ picked: boolean }>) {
  const t = useT();
  const locale = useLocale();
  return (
    <>
      <GapStill still={listed?.stillUrl ?? null} />
      <EpisodeText
        name={gapName(t, { episode, listed })}
        tone={picked ? 'text' : 'white/70'}
        facts={gapLines({ t, locale }, { episode, listed })}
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
  const t = useT();
  if (pending) {
    return (
      <Box style={episodeRowStyles.pending}>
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
      label={[gapName(t, gap), ...gapPlace(t, gap)].join(', ')}
      onPress={onToggle}
    >
      <GapWords {...gap} picked={selected} />
      <CheckboxFace checked={selected} />
    </Focusable>
  );
}
