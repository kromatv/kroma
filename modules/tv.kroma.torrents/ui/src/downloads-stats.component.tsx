import { useFormat, useT } from '@kromatv/module-sdk';
import { Row } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { shareRatio, waitingIn } from './queue-figures';
import type { DownloadStatsView, SpeedSample } from './schemas';
import { StatTile } from './stat-tile.component';
import { useLiveStats } from './use-live-stats.hook';

const GAP = 10;
const PAIR_MIN = 360;

const WINDOW_SAMPLES = 36;
const QUIET_BPS = 128 * 1024;
const QUIET_COUNT = 4;

interface TilesProps {
  stats: DownloadStatsView;
  samples: readonly SpeedSample[];
}

/** What moves in the queue now and what has moved ever, live. */
export function DownloadStats({ stats: polled }: Readonly<{ stats: DownloadStatsView }>) {
  const stats = useLiveStats(polled);
  const samples = useMemo(() => stats.history.slice(-WINDOW_SAMPLES), [stats.history]);
  return (
    <Row wrap align="stretch" gap={GAP} mb={18}>
      <Pair>
        <SpeedTiles stats={stats} samples={samples} />
      </Pair>
      <Pair>
        <CountTiles stats={stats} samples={samples} />
      </Pair>
    </Row>
  );
}

function Pair({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Row flex minW={PAIR_MIN} align="stretch" gap={GAP}>
      {children}
    </Row>
  );
}

function SpeedTiles({ stats, samples }: Readonly<TilesProps>) {
  const t = useT();
  const fmt = useFormat();
  const uploaded = useUploadedLine(stats);
  const trace = { samples, quietCeiling: QUIET_BPS, curve: 'monotone' } as const;
  return (
    <>
      <StatTile
        {...trace}
        icon="download"
        label={t('downloads.statDown')}
        value={`${fmt.bytes(stats.downBps)}/s`}
        tone="accent"
        foot={t('downloads.totalDown', { total: fmt.bytes(stats.totalDownloadedBytes) })}
        field="downBps"
      />
      <StatTile
        {...trace}
        icon="upload"
        label={t('downloads.statUp')}
        value={`${fmt.bytes(stats.upBps)}/s`}
        tone="success"
        foot={uploaded}
        field="upBps"
      />
    </>
  );
}

function useUploadedLine(stats: DownloadStatsView): string {
  const t = useT();
  const fmt = useFormat();
  const total = fmt.bytes(stats.totalUploadedBytes);
  const ratio = shareRatio(stats);
  return ratio ? t('downloads.totalUpRatio', { total, ratio }) : t('downloads.totalUp', { total });
}

function CountTiles({ stats, samples }: Readonly<TilesProps>) {
  const t = useT();
  const trace = { samples, quietCeiling: QUIET_COUNT, curve: 'linear', tone: 'text' } as const;
  return (
    <>
      <StatTile
        {...trace}
        icon="player-play"
        label={t('downloads.statActive')}
        value={String(stats.active)}
        foot={t('downloads.waiting', { count: String(waitingIn(stats.byStatus)) })}
        field="active"
      />
      <StatTile
        {...trace}
        icon="users"
        label={t('downloads.statPeers')}
        value={String(stats.peers)}
        foot={t('downloads.peersFoot')}
        field="peers"
      />
    </>
  );
}
