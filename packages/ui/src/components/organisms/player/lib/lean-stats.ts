// For surfaces whose player exposes no decode counters; the web builds its own
// richer snapshot instead.

import { pictureFormat } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { PlayerMeter, PlayerStats } from '#ui/components/organisms/player/types';
import type { PlayerAudioTrack, PlayerStatsItem } from '../media-types';

/** Typed structurally so React Native surfaces can satisfy it with no DOM lib. */
export interface LeanStatsVideoHandle {
  videoWidth: number;
  videoHeight: number;
  getVideoPlaybackQuality?: () => { droppedVideoFrames: number; totalVideoFrames: number };
}

export interface LeanStatsInput {
  item: PlayerStatsItem;
  cur: number;
  dur: number;
  bufEnd: number | null;
  audioTracks: PlayerAudioTrack[];
  audioIndex: number;
  /** Null for native planes (AVPlay / mpv / exo / AVPlayer). */
  video: LeanStatsVideoHandle | null;
  /** The forward buffer a healthy stream keeps on THIS player, which is what
   *  the meter is read against. Defaults to ten seconds; a player whose cache
   *  window is a second and a half by design reads permanently critical against
   *  a single constant. */
  bufferTarget?: number;
  mode: string;
  t: Translate;
  extra?: NonNullable<PlayerStats['extra']>;
  meters?: NonNullable<PlayerStats['meters']>;
}

const LOW_BUFFER_SEC = 10;

function audioFormat({ audioTracks, audioIndex }: LeanStatsInput): string | undefined {
  const track = audioTracks.find((a) => a.index === audioIndex) ?? audioTracks[0];
  if (!track) {
    return undefined;
  }
  const channels = track.channels ? ` ${track.channels}.0` : '';
  const lang = track.language ? ` (${track.language})` : '';
  return `${track.codec.toUpperCase()}${channels}${lang}`;
}

const liveOr = (live = 0, stored?: number | null) => (live > 0 ? live : stored);

function resolution({ item, video }: LeanStatsInput): string | undefined {
  const width = liveOr(video?.videoWidth, item.video?.width);
  const height = liveOr(video?.videoHeight, item.video?.height);
  return width && height ? `${width}×${height}` : undefined;
}

function dropped({ video }: LeanStatsInput): string | undefined {
  const frames = video?.getVideoPlaybackQuality?.();
  return frames && `${frames.droppedVideoFrames} / ${frames.totalVideoFrames}`;
}

function bufferMeter({ cur, bufEnd, bufferTarget, t }: LeanStatsInput): PlayerMeter | null {
  if (bufEnd == null) {
    return null;
  }
  const ahead = (seconds: string) => t('stats.bufferAhead', { seconds });
  const value = Math.max(0, bufEnd - cur);
  const target = bufferTarget ?? LOW_BUFFER_SEC;
  return {
    key: 'buffer',
    label: t('stats.buffer'),
    value,
    display: ahead(value.toFixed(1)),
    reference: { value: target, label: ahead(String(target)) },
  };
}

function rows({ item, cur, dur, extra = [], t }: LeanStatsInput): PlayerStats['extra'] {
  return [
    { label: t('stats.title2'), value: item.title },
    { label: t('stats.container'), value: (item.container ?? '').toUpperCase() },
    { label: t('stats.position'), value: `${Math.floor(cur)}s / ${Math.floor(dur)}s` },
    ...extra,
  ];
}

/** Dropped frames appear only when an in-page <video> is present. The buffer is
 * a live meter as well as a row, because its history is the diagnostic, and it
 * is left out where the backend reports no buffered range. */
export function buildLeanStats(s: LeanStatsInput): PlayerStats {
  const buffer = bufferMeter(s);
  const others = s.meters ?? [];
  return {
    mode: s.mode,
    resolution: resolution(s),
    videoCodec: s.item.video ? pictureFormat(s.item.video) : undefined,
    audioFormat: audioFormat(s),
    buffer: buffer?.display,
    dropped: dropped(s),
    meters: buffer ? [buffer, ...others] : [...others],
    extra: rows(s),
  };
}
