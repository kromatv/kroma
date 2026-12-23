import { useEffect, useState } from 'react';
import type { PlayerController, PlayerStats } from '#ui/components/organisms/player/types';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { type SampleHistory, withSamples } from './stats-series';

const POLL_MS = 500;

interface LiveStats {
  stats: PlayerStats;
  history: SampleHistory;
}

/** What the player says of itself, asked twice a second, with the samples each
 * meter left behind. The controller is rebuilt on every playback tick, so the
 * timer calls one stable callback: it would otherwise restart before it fires. */
export function useLiveStats(controller: Pick<PlayerController, 'getStats'>): LiveStats {
  const [live, setLive] = useState<LiveStats>(() => ({
    stats: controller.getStats(),
    history: new Map(),
  }));
  const poll = useStableCallback(() => {
    const stats = controller.getStats();
    setLive(({ history }) => ({ stats, history: withSamples(history, stats.meters ?? []) }));
  });

  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  return live;
}
