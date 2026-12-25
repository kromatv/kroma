import type { KromaClient } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { type RefObject, useEffect, useId, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { type PlaybackReport, PlaybackSession, playbackSessionId } from './playback-session';
import { watchTermination } from './playback-termination';

export interface PlaybackHeartbeatParams {
  client: KromaClient;
  /** Gates pinging (web: signed-in; TV: `client.hasAuth`). */
  enabled: boolean;
  itemId: ItemId;
  durationMs: number | null;
  /** Absolute current position in seconds (offset-aware on the web seamless stream). */
  getPosition: () => number;
  /** Absolute position the surface has buffered up to, in seconds, where it can
   * say. Omitted from the ping when absent or undefined. */
  getBuffered?: () => number | undefined;
  /** The current transport state (`buffering` = playing but stalled/rebuffering). */
  getState: () => 'playing' | 'paused' | 'buffering';
  /** Label of the audio track the viewer has selected (omit → keep server default). */
  getAudio?: () => string | undefined;
  /** Label of the selected subtitle track, or an "off" label (omit → unchanged). */
  getSubtitle?: () => string | undefined;
  mode: 'direct' | 'remux' | 'transcode';
  player: string;
  device: string;
  /** Base URL for the live-events stream (web: apiBase(); TV: client.baseUrl). */
  eventsBaseUrl: string;
  /** Where the event socket reads its bearer. Defaults to the client's session. */
  eventsToken?: () => string | undefined;
  /** Session-id platform prefix, e.g. `'web'` | `'tv'`. */
  idPrefix: string;
  /** Fired the first time the session is terminated (admin stop, or a 410). */
  onTerminated: (message: string) => void;
  /** Element whose play/pause events trigger a prompt heartbeat (TV). */
  videoRef?: RefObject<HTMLVideoElement | null>;
  /** A value that, when it changes, triggers a prompt heartbeat (web passes its
   * React `playing` state). Omit to rely solely on `videoRef`. */
  pingSignal?: unknown;
}

const BEAT_EVERY_MS = 10_000;

const toMs = (seconds: number) => Math.round(seconds * 1000);

function reportOf(params: PlaybackHeartbeatParams): PlaybackReport {
  const { itemId, durationMs, mode, player, device } = params;
  const buffered = params.getBuffered?.();
  return {
    itemId,
    durationMs,
    mode,
    player,
    device,
    positionMs: toMs(params.getPosition()),
    state: params.getState(),
    audio: params.getAudio?.(),
    subtitle: params.getSubtitle?.(),
    ...(buffered === undefined ? {} : { bufferedMs: toMs(buffered) }),
  };
}

function onPlayOrPause(video: HTMLVideoElement | null | undefined, run: () => void): () => void {
  video?.addEventListener('play', run);
  video?.addEventListener('pause', run);
  return () => {
    video?.removeEventListener('play', run);
    video?.removeEventListener('pause', run);
  };
}

/** The session of the title that plays now: another title opens one of its own. */
function useSession({ client, itemId, idPrefix, ...params }: PlaybackHeartbeatParams) {
  const owner = useId();
  const onTerminated = useStableCallback(params.onTerminated);
  const open = () => ({
    itemId,
    session: new PlaybackSession(playbackSessionId(idPrefix, owner), onTerminated),
  });
  const [viewing, setViewing] = useState(open);
  if (viewing.itemId !== itemId) {
    setViewing(open);
  }
  const { session } = viewing;
  const close = useStableCallback((ended: PlaybackSession) => ended.close(client.playback));
  useEffect(() => () => close(session), [session, close]);
  return session;
}

function useBeats(params: PlaybackHeartbeatParams, session: PlaybackSession, beat: () => void) {
  const { client, enabled, videoRef } = params;
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the element is read when the loop starts; a new ref object must not restart it.
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    beat();
    const timer = setInterval(beat, BEAT_EVERY_MS);
    const unlisten = onPlayOrPause(videoRef?.current, beat);
    return () => {
      clearInterval(timer);
      unlisten();
    };
  }, [client, enabled, session, beat]);
}

function useTermination(params: PlaybackHeartbeatParams, session: PlaybackSession) {
  const { client, enabled, eventsBaseUrl: baseUrl, eventsToken: token } = params;
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the socket lives per enabled/baseUrl; the token closure reads its live value at handshake time.
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    return watchTermination(client, session, { baseUrl, token });
  }, [enabled, baseUrl, session]);
}

/**
 * Reports what a player plays to the server for as long as it is mounted: every
 * ten seconds, and at once when `pingSignal` or the element says it moved or
 * stopped. The session ends with the title or the component, or when an
 * administrator stops it, which `onTerminated` hears once. A client swapped
 * underneath a playing surface keeps the same session.
 */
export function usePlaybackHeartbeat(params: PlaybackHeartbeatParams): void {
  const { client, enabled, pingSignal } = params;
  const session = useSession(params);
  const beat = useStableCallback(() => {
    if (enabled) {
      session.beat(client.playback, () => reportOf(params));
    }
  });

  useBeats(params, session, beat);
  useEffect(() => {
    if (pingSignal !== undefined) {
      beat();
    }
  }, [pingSignal, beat]);
  useTermination(params, session);
}
