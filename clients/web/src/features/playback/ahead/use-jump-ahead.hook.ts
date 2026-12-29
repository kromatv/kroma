import type { MediaItem } from '@kromatv/client/media';
import { isKnownFarAway } from '@kromatv/core';
import { useCallback, useEffect, useRef } from 'react';
import { isWorthAsking } from '#web/features/playback/ahead/worth-asking';
import { isWithinStream } from '#web/features/playback/element/seek-video';
import { askAhead } from '#web/features/playback/stream/stream-ahead';
import { streamUrls } from '#web/features/playback/stream/stream-urls';
import type { AnchoredStream } from '#web/features/playback/stream/use-anchored-stream.hook';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

const REST_MS = 100;
const SPARE_SEC = 10;

interface JumpAheadOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  item: MediaItem;
  stream: Pick<AnchoredStream, 'decision' | 'throughShaka' | 'audioIndex' | 'baseSec' | 'isWhole'>;
  cur: number;
  bufEnd: number;
}

const nothing = () => {};

/** Takes the second of the film the viewer points at on the seek bar, `null` for
 * none. Once they stay there, someone far from the server gets the film from
 * there asked for, for `askStream` to pick up. The film being watched goes first:
 * nothing is asked for while little of it is in, nor while it is paused, when the
 * server may take its stream for one nobody watches. */
export function useJumpAhead(options: JumpAheadOptions): (sec: number | null) => void {
  const { videoRef, item, stream, cur, bufEnd } = options;
  const { media, route } = useKromaClient();
  const stayAt = useStay();

  const hasTime = () =>
    isKnownFarAway(route.media()) &&
    bufEnd - cur >= SPARE_SEC &&
    isWorthAsking(item, stream.decision);
  const ask = (anchor: number) => {
    const video = videoRef.current;
    return video && !video.paused && !isWithinStream(video.buffered, stream, anchor)
      ? askAhead(streamUrls(media, { ...stream, itemId: item.id, anchor }))
      : nothing;
  };
  return (sec) => stayAt(sec !== null && hasTime() ? () => ask(sec) : null);
}

function useStay(): (arrive: (() => () => void) | null) => void {
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leave = useRef(nothing);
  const stay = useCallback((arrive: (() => () => void) | null) => {
    clearTimeout(resting.current);
    leave.current();
    leave.current = nothing;
    if (arrive) {
      resting.current = setTimeout(() => {
        leave.current = arrive();
      }, REST_MS);
    }
  }, []);
  useEffect(() => () => stay(null), [stay]);
  return stay;
}
