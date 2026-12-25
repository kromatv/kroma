import { usePlaybackHeartbeat } from '@kromatv/ui';
import type { RefObject } from 'react';
import { type BrowserName, browserName } from '#web/features/playback/stats/browser-name';
import type { MovieView } from '#web/shared/lib/connection/api';
import { apiBase } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

interface Params {
  item: MovieView;
  getPosition: () => number;
  videoRef: RefObject<HTMLVideoElement | null>;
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
    pingSignal: `${params.playing}|${params.waiting}|${params.audioLabel ?? ''}|${params.subtitleLabel ?? ''}`,
    onTerminated: (message) => params.onTerminated?.(message),
  });
}
