import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { mediaKeyCommand, RemoteKey } from '#tv/features/playback/player/media-keys';
import { posterBytes } from '#tv/features/playback/player/now-playing-artwork';
import { useShellEvent } from '#tv/features/playback/player/use-shell-event.hook';
import { getTauri, type TauriBridge } from '#tv/shared/playback/engine';

export interface NowPlayingInput {
  client: KromaClient;
  item: MediaItem;
  title: string;
  subtitle: string;
  durationSec: number;
  positionSec: number;
  playing: boolean;
  seekTo: (sec: number) => void;
  seek: (deltaSec: number) => void;
  seekNonce: number;
}

type FilmInfo = Pick<
  NowPlayingInput,
  'title' | 'subtitle' | 'durationSec' | 'positionSec' | 'playing'
>;

const MediaKeyAction = z.string().catch('');

const shellWithWidget = () => ('__KROMA_MPV__' in globalThis ? getTauri() : null);

function useMediaKeys(
  shell: TauriBridge | null,
  { playing, seek, seekTo }: Pick<NowPlayingInput, 'playing' | 'seek' | 'seekTo'>,
): void {
  useShellEvent(shell, 'media-seek', (payload) => {
    const sec = Number(payload ?? Number.NaN);
    if (Number.isFinite(sec)) {
      seekTo(sec);
    }
  });

  const [remote] = useState(() => new RemoteKey());
  useEffect(() => () => remote.release(), [remote]);
  useShellEvent(shell, 'media-key', (payload) => {
    const command = mediaKeyCommand(MediaKeyAction.parse(payload), { playing });
    switch (command.does) {
      case 'skip':
        seek(command.sec);
        break;
      case 'press':
        remote.press(command.key);
        break;
      case 'hold':
        remote.hold(command.key);
        break;
      case 'release':
        remote.release();
        break;
      case 'nothing':
        break;
    }
  });
}

/** Sends the film as it is when called; an empty artwork keeps the poster on show. */
function useWidgetPush(shell: TauriBridge | null, info: FilmInfo): (artwork: number[]) => void {
  // Current values in a ref so the effects that push don't re-run on every position
  // tick (they only care about item changes / play-pause), yet always send fresh data.
  const infoRef = useRef(info);
  useEffect(() => {
    infoRef.current = info;
  });
  return useCallback(
    (artwork: number[]) => {
      const { title, subtitle, durationSec, positionSec, playing } = infoRef.current;
      const film = {
        title,
        artist: subtitle,
        duration: durationSec,
        position: positionSec,
        playing,
        artwork,
      };
      void shell?.core.invoke('set_now_playing', film).catch(() => undefined);
    },
    [shell],
  );
}

/** Pushes the current item + playback progress to the OS "Now Playing" widget
 * via the native shell's `set_now_playing` command, and honors its scrubber and
 * the keyboard's media keys. Only active on the macOS libmpv shell; a no-op
 * everywhere else. */
export function useNowPlaying(input: NowPlayingInput): void {
  const { client, item, playing, seekNonce } = input;
  const shell = shellWithWidget();
  const push = useWidgetPush(shell, input);
  useMediaKeys(shell, input);

  // On item change ONLY: resolve + rasterize the poster, then push the full info.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- key on item.id (not identity); title/subtitle/duration are read via ref in push.
  useEffect(() => {
    if (!shell) {
      return undefined;
    }
    let cancelled = false;
    void posterBytes(client, item).then((artwork) => {
      if (!cancelled) {
        push(artwork);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shell, client, item.id, push]);

  // On play/pause and after a seek: update the rate + elapsed time (keep the current poster).
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- fire on play/pause and seeks; the value is read via ref in push.
  useEffect(() => {
    if (shell) {
      push([]);
    }
  }, [shell, playing, seekNonce, push]);
}
