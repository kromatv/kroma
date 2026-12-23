import type { Translate } from '@kromatv/i18n';
import { type PlayerStats, useLocale } from '@kromatv/ui';
import { useCallback, useEffect, useRef } from 'react';
import { makeFpsSampler, readEngineStats } from '#web/features/playback/stats/engine-stats';
import { useFileSize } from '#web/features/playback/stats/use-file-size.hook';
import type { VideoPlayback } from '#web/features/playback/engine/video-engine';
import { buildWebStats } from '#web/features/playback/stats/web-stats';
import type { MovieView } from '#web/shared/lib/connection/api';

/** Reads the figures of the "stats for nerds" panel as they are when it asks. */
export function useWebStats(item: MovieView, pb: VideoPlayback, t: Translate): () => PlayerStats {
  const locale = useLocale();
  const bytes = useFileSize(item.id);
  const fpsSampler = useRef(makeFpsSampler());
  const latest = useRef<() => PlayerStats>(() => ({}));
  useEffect(() => {
    latest.current = () =>
      buildWebStats({
        v: pb.videoRef.current,
        item,
        cur: pb.cur,
        dur: pb.dur,
        bufEnd: pb.bufEnd,
        useHls: pb.useHls,
        aac: pb.aac,
        anchor: pb.anchor,
        baseSec: pb.baseSec,
        audioTracks: pb.audioTracks,
        audioIndex: pb.audioIndex,
        fps: fpsSampler.current(pb.videoRef.current),
        engine: readEngineStats(pb.hlsRef.current, pb.shakaRef.current),
        bytes,
        t,
        locale,
      });
  });
  return useCallback(() => latest.current(), []);
}
