import type { Translate } from '@kromatv/i18n';
import { type PlayerStats, useLocale } from '@kromatv/ui';
import { useEffect, useRef } from 'react';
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
        ...pb,
        v: pb.videoRef.current,
        item,
        fps: fpsSampler.current(pb.videoRef.current),
        engine: readEngineStats(pb.hlsRef.current, pb.shakaRef.current),
        bytes,
        t,
        locale,
      });
  });
  return () => latest.current();
}
