import type { SubtitleId } from '@kromatv/client/subtitles';
import type { Translate } from '@kromatv/i18n';
import type { PlayerSub, SubtitleGenBundle } from '@kromatv/ui';
import { useCallback, useMemo, useState } from 'react';
import {
  downloadedIndex,
  downloadedTracks,
  playableTracks,
  selectionAfterDelete,
  subtitleLabel,
} from '#web/features/playback/subtitles/subtitle-tracks';
import { useDownloadedSubtitles } from '#web/features/playback/subtitles/use-downloaded-subtitles.hook';
import { useSubtitleGeneration } from '#web/features/playback/subtitles/use-subtitle-generation.hook';
import { useSubtitleSelection } from '#web/features/playback/subtitles/use-subtitle-selection.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface WebSubtitles {
  subtitles: PlayerSub[];
  activeIndex: number | null;
  setActive: (index: number | null) => void;
  markFailed: (index: number) => void;
  subtitleGen: SubtitleGenBundle;
  label: string;
}

/**
 * Web subtitle state: the embedded text tracks merged with online/AI-generated
 * ones, minus any that failed to load, the active selection (with the account's
 * preferred language auto-applied once), plus the prop-driven generation bundle
 * the shared Settings panel consumes. AI tracks get indices 1000+ so they never
 * collide with embedded ones.
 */
export function useWebSubtitles(item: MovieView, t: Translate): WebSubtitles {
  const { artwork } = useWebRuntime().client.media;
  const { downloaded, reload, remove } = useDownloadedSubtitles(item.id);
  const tracks = useMemo(
    () => [...item.subs, ...downloadedTracks(downloaded, (url) => artwork.resolve(url))],
    [item.subs, downloaded, artwork],
  );
  const { activeIndex, select, pick } = useSubtitleSelection(item.subs, tracks);

  const selectProduced = useCallback(
    (subId: SubtitleId) =>
      reload((list) => {
        const position = list.findIndex((sub) => sub.id === subId);
        if (position >= 0) {
          select(downloadedIndex(position));
        }
      }),
    [reload, select],
  );
  const generation = useSubtitleGeneration({
    itemId: item.id,
    tracks,
    onAccepted: reload,
    onComplete: selectProduced,
  });

  const onDelete = useCallback(
    (subId: string) => {
      const position = downloaded.findIndex((sub) => sub.id === subId);
      if (position >= 0) {
        select((active) => selectionAfterDelete(active, position));
      }
      remove(subId);
    },
    [downloaded, remove, select],
  );

  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set());
  const markFailed = useCallback(
    (index: number) => {
      setFailed((known) => (known.has(index) ? known : new Set(known).add(index)));
      select((active) => (active === index ? null : active));
    },
    [select],
  );

  const subtitles = useMemo(() => playableTracks(tracks, failed), [tracks, failed]);
  return {
    subtitles,
    activeIndex,
    setActive: pick,
    markFailed,
    subtitleGen: { ...generation, onDelete },
    label: subtitleLabel(t, tracks, activeIndex),
  };
}
