import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf } from '@kromatv/core';
import { audioFilterLabels, buildLeanStats, type PlayerMeter, type PlayerStats } from '@kromatv/ui';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { BandwidthMeter, bytesPerSecond } from './bandwidth-meter';
import type { Engine } from './engine';

type PlayedEngine = Omit<Engine, 'player'>;
type Translate = ReturnType<typeof useT>;

function sourceMode({ offline, mode }: PlayedEngine): string {
  if (offline) {
    return 'Direct · local';
  }
  return mode === 'direct' ? 'Direct' : 'HLS';
}

function playbackRows({ offline, rate, filter }: PlayedEngine, t: Translate) {
  const group = t('stats.playback');
  const speed = {
    label: t('stats.speed'),
    value: rate === 1 ? t('player.normalSpeed') : `${rate}×`,
    group,
  };
  const filtered = { label: t('player.audioFilters'), value: audioFilterLabels(t)[filter], group };
  return offline ? [speed] : [speed, filtered];
}

function bandwidthMeters(mbps: number, t: Translate): PlayerMeter[] {
  return [
    {
      key: 'bandwidth',
      label: t('stats.bandwidth'),
      value: mbps,
      display: `${mbps.toFixed(2)} Mb/s`,
    },
  ];
}

/** Reads what the statistics panel of a phone player says at that moment. */
export function usePhoneStats(engine: PlayedEngine, item: MediaItem): () => PlayerStats {
  const t = useT();
  const [meter] = useState(() => new BandwidthMeter());
  const { offline, audioIndex } = engine;
  const weight = offline ? null : bytesPerSecond(item);
  return () =>
    buildLeanStats({
      item,
      cur: engine.cur,
      dur: engine.dur,
      bufEnd: engine.buffered,
      audioTracks: offline ? [] : audioTracksOf(item),
      audioIndex,
      video: null,
      mode: sourceMode(engine),
      t,
      meters: weight === null ? undefined : bandwidthMeters(meter.read(engine.buffered, weight), t),
      extra: playbackRows(engine, t),
    });
}
