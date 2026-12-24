import type { PlayerMeter } from '@kromatv/ui';
import type { Language } from '@kromatv/ui/intl';
import { bitRate } from '#web/features/playback/stats/stats-format';
import type { WebStatsInput } from '#web/features/playback/stats/stats-input';

// A low-water mark, not the goal: the goal is per-title (see `itemBufferPlan`),
// and 10 s is Shaka's own default `bufferingGoal`.
const LOW_BUFFER_SEC = 10;

type RateFace = Pick<PlayerMeter, 'key' | 'label' | 'chartLabel' | 'band'>;

function rateMeter(face: RateFace, kbps: number | undefined, language: Language): PlayerMeter[] {
  if (!kbps) {
    return [];
  }
  return [{ ...face, value: kbps, display: bitRate(kbps, language) ?? '-', chart: 'throughput' }];
}

function bufferMeter({ t }: Language, aheadSec: number): PlayerMeter {
  return {
    key: 'buffer',
    label: t('stats.buffer'),
    value: aheadSec,
    display: t('stats.bufferAhead', { seconds: aheadSec.toFixed(1) }),
    reference: {
      value: LOW_BUFFER_SEC,
      label: t('stats.bufferAhead', { seconds: String(LOW_BUFFER_SEC) }),
    },
  };
}

/** The figures the panel draws over time. Bandwidth and bitrate share one chart:
 * the gap between them is the diagnostic, and bandwidth, first, owns the band
 * drawn between the pair. Colours are the panel's to assign, from a
 * colourblind-safe palette. */
export function statsMeters(s: WebStatsInput, aheadSec: number): PlayerMeter[] {
  const { t, engine } = s;
  const bandwidth = rateMeter(
    {
      key: 'bandwidth',
      label: t('stats.bandwidth'),
      chartLabel: t('stats.throughput'),
      band: true,
    },
    engine?.estBandwidthKbps,
    s,
  );
  const bitrate = rateMeter(
    { key: 'bitrate', label: t('stats.streamBitrate') },
    engine?.streamBitrateKbps,
    s,
  );
  return [...bandwidth, ...bitrate, bufferMeter(s, aheadSec)];
}
