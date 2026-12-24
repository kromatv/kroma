import { usePlaybackHeartbeat } from '@kromatv/ui';
import type { RefObject } from 'react';
import { type BrowserName, browserName } from '#web/features/playback/stats/browser-name';
import type { MovieView } from '#web/shared/lib/connection/api';
import { apiBase } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

// Web adapter over the shared playback heartbeat (@kromatv/ui): supplies the signed-in
// client, browser-UA labels, the offset-aware position, and drives the prompt ping
// off the player's React `playing` state. See `usePlaybackHeartbeat` for the loop.

interface Params {
  item: MovieView;
  getPosition: () => number;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Where the element's clock sits on the title's, so a buffered range reads as
   *  an absolute position on a re-anchored stream. */
  baseSec: number;
  playing: boolean;
  waiting: boolean;
  audioLabel?: string;
  subtitleLabel?: string;
  mode: 'direct' | 'remux' | 'transcode';
  onTerminated?: (message: string) => void;
}

function bufferedAhead(video: HTMLVideoElement | null, baseSec: number): number | undefined {
  if (!video) {
    return undefined;
  }
  const { buffered, currentTime } = video;
  for (let i = 0; i < buffered.length; i++) {
    if (currentTime >= buffered.start(i) && currentTime <= buffered.end(i)) {
      return baseSec + buffered.end(i);
    }
  }
  return undefined;
}

function thisBrowser(): BrowserName {
  if (typeof navigator === 'undefined') {
    return { player: 'KROMA Web', device: 'Navigateur' };
  }
  return browserName(navigator.userAgent);
}

export function usePlaybackSession(params: Params): void {
  const { client, user } = useAuth();
  const { player, device } = thisBrowser();
  usePlaybackHeartbeat({
    client,
    enabled: !!user,
    itemId: params.item.id,
    durationMs: params.item.durationMs ?? null,
    getPosition: params.getPosition,
    getBuffered: () => bufferedAhead(params.videoRef.current, params.baseSec),
    getState: () => {
      if (!params.playing) {
        return 'paused';
      }
      return params.waiting ? 'buffering' : 'playing';
    },
    getAudio: () => params.audioLabel,
    getSubtitle: () => params.subtitleLabel,
    mode: params.mode,
    player,
    device,
    eventsBaseUrl: apiBase(),
    idPrefix: 'web',
    // Ping promptly on any of these (not just the 10s beat) so buffering + a
    // track switch surface on the dashboard near-instantly.
    pingSignal: `${params.playing}|${params.waiting}|${params.audioLabel ?? ''}|${params.subtitleLabel ?? ''}`,
    onTerminated: (message) => params.onTerminated?.(message),
  });
}
