import type { AudioTrack } from '@kromatv/client/media';
import { channelLabel, pictureFormat } from '@kromatv/core';
import type { PlayerStats } from '@kromatv/ui';
import { dimensions } from '#web/features/playback/stats/stats-format';
import {
  type ElementFacts,
  frameCounts,
  NO_ELEMENT,
  type WebStatsInput,
} from '#web/features/playback/stats/stats-input';
import { statsMeters } from '#web/features/playback/stats/stats-meters';
import { statsRows } from '#web/features/playback/stats/stats-rows';

function modeLabel({ useHls, aac }: WebStatsInput): string {
  const hls = aac ? 'HLS · AAC' : 'HLS · copy';
  return useHls ? hls : 'Direct';
}

function resolution({ item }: WebStatsInput, v: ElementFacts): string | undefined {
  return dimensions(
    v.videoWidth || (item.video?.width ?? 0),
    v.videoHeight || (item.video?.height ?? 0),
  );
}

function trackDetails({ channels, language }: AudioTrack): string {
  const layout = channelLabel(channels);
  return [layout && ` ${layout}`, language && ` (${language})`].filter(Boolean).join('');
}

function audioFormat({ item, audioTracks, audioIndex }: WebStatsInput): string {
  const track = audioTracks.find((candidate) => candidate.index === audioIndex) ?? audioTracks[0];
  const codec = (track?.codec ?? item.audio?.codec ?? '-').toUpperCase();
  return track ? `${codec}${trackDetails(track)}` : codec;
}

function averageRate({ bytes, dur }: WebStatsInput): string | undefined {
  const mbps = bytes && dur ? (bytes * 8) / dur / 1e6 : 0;
  return mbps ? `${mbps.toFixed(2)} Mb/s` : undefined;
}

/** The "stats for nerds" snapshot for the shared StatsPanel. */
export function buildWebStats(s: WebStatsInput): PlayerStats {
  const { item, fps = 0, t } = s;
  const v = s.v ?? NO_ELEMENT;
  const { droppedVideoFrames, totalVideoFrames } = frameCounts(v);
  const aheadSec = Math.max(0, s.bufEnd - s.cur);
  return {
    mode: modeLabel(s),
    resolution: resolution(s, v),
    videoCodec: item.video ? pictureFormat(item.video) : '-',
    fps: fps > 0 ? `${fps.toFixed(2)} fps` : undefined,
    audioFormat: audioFormat(s),
    bitrate: averageRate(s),
    buffer: t('stats.bufferAhead', { seconds: aheadSec.toFixed(1) }),
    dropped: `${droppedVideoFrames} / ${totalVideoFrames}`,
    extra: statsRows(s, v),
    meters: statsMeters(s, aheadSec),
  };
}
