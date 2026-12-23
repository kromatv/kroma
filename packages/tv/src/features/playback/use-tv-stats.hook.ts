import type { MediaItem } from '@kromatv/client/media';
import { buildLeanStats, useT } from '@kromatv/ui';
import { useCallback, useEffect, useRef } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** The seconds held ahead that count as healthy, where the default is too many:
 * libVLC is opened with a 1.5 s cache on purpose. */
const BUFFER_TARGET_SEC: Partial<Record<Playback['surface'], number>> = { vlc: 1.5 };

const engineRows = (pb: Playback) =>
  pb.engineRef.current
    ?.debugRows?.()
    .map(({ label, value }) => ({ label, value, group: 'Engine' }));

/** Reads the statistics panel's figures as they are when it asks. */
export function useTvStats(item: MediaItem, pb: Playback) {
  const t = useT();
  const read = useRef<() => ReturnType<typeof buildLeanStats>>(() => ({}));
  useEffect(() => {
    read.current = () =>
      buildLeanStats({
        item,
        cur: pb.cur,
        dur: pb.dur,
        bufEnd: pb.bufEnd,
        audioTracks: pb.audioTracks,
        audioIndex: pb.audioIndex,
        video: pb.videoRef.current,
        mode: pb.surface,
        bufferTarget: BUFFER_TARGET_SEC[pb.surface],
        t,
        extra: engineRows(pb),
      });
  });
  return useCallback(() => read.current(), []);
}
