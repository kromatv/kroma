import { playheadWatch, type WaitReason, waitReason } from '@kromatv/core';
import { type RefObject, useEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';

const EVENTS = [
  'loadstart',
  'loadedmetadata',
  'loadeddata',
  'canplay',
  'canplaythrough',
  'playing',
  'waiting',
  'seeking',
  'seeked',
  'play',
  'pause',
  'ended',
  'emptied',
  'suspend',
  'stalled',
  'error',
] as const;

const POLL_MS = 250;

export interface WaitWatch {
  videoRef: RefObject<HTMLVideoElement | null>;
  intent: boolean;
  attaching: boolean;
  stuck: boolean;
  remount: string;
}

type ViewerWait = Pick<WaitWatch, 'intent' | 'attaching' | 'stuck'>;

function readWait(
  v: HTMLVideoElement,
  { intent, attaching, stuck }: ViewerWait,
  playhead: ReturnType<typeof playheadWatch>,
): WaitReason | null {
  const { readyState, networkState, seeking, ended } = v;
  const playing = intent && !v.paused && !seeking && !ended;
  const frozen = stuck || playhead.observe(v.currentTime, playing, Date.now());
  return waitReason({ intent, attaching, readyState, networkState, seeking, ended, frozen });
}

/** What the viewer is waiting on right now (see `waitReason`), re-read on every
 * element event that can change it and on a poll that also watches the playhead
 * move, for the waits that change no state and fire no event. */
export function useWaitReason({
  videoRef,
  intent,
  attaching,
  stuck,
  remount,
}: WaitWatch): WaitReason | null {
  const withoutElement = attaching ? 'loading' : null;
  const [reason, setReason] = useState<WaitReason | null>(withoutElement);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `remount` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) {
      setReason(withoutElement);
      return undefined;
    }
    const playhead = playheadWatch();
    const read = () => setReason(readWait(v, { intent, attaching, stuck }, playhead));
    read();
    const stopListening = addMediaListeners(
      v,
      EVENTS.map((event) => [event, read]),
    );
    const poll = setInterval(read, POLL_MS);
    return () => {
      stopListening();
      clearInterval(poll);
    };
  }, [videoRef, intent, attaching, withoutElement, stuck, remount]);

  return reason;
}
