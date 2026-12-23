import { type RefObject, useRef, useState } from 'react';
import type { GestureResponderHandlers, PointerEvent, ViewProps } from 'react-native';
import {
  type DragTrack,
  useDragTrack,
} from '#ui/components/organisms/player/hooks/use-drag-track.hook';
import { msAtOffset, type TrackSegment } from '#ui/components/organisms/player/lib/seek-track';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useTrackGesture } from '../track-gesture.hook';

interface SeekPointerOptions {
  segs: readonly TrackSegment[];
  dur: number;
  /** The second the bar stands on while it has the focus, null without it. */
  focusedAt: number | null;
  onScrub: (sec: number) => void;
  onScrubCommit: () => void;
}

interface SeekPointer {
  /** The second a finger, a cursor or the remote points at, null while none does. */
  sec: number | null;
  track: DragTrack;
  handlers: ViewProps;
}

/** What a finger and a cursor do to the seek bar: a drag scrubs and commits as
 * it lets go, a hover only points. */
export function useSeekPointer(options: SeekPointerOptions): SeekPointer {
  const { segs, dur, focusedAt } = options;
  const track = useDragTrack();
  const [sec, setSec] = useState<number | null>(null);
  const pointerDriving = usePointerDriving();

  const secAt = (offset: number | null) => {
    if (offset == null || dur <= 0 || track.width <= 0) {
      return null;
    }
    return msAtOffset(Math.max(0, Math.min(track.width, offset)), segs, track.width) / 1000;
  };
  const { pan, dragging } = useScrub({ ...options, track, secAt, setSec });
  const hover = (offset: number | null) => {
    if (!dragging.current) {
      setSec(secAt(offset));
    }
  };
  return {
    sec: sec ?? (pointerDriving() ? null : focusedAt),
    track,
    handlers: {
      ...pan,
      onPointerEnter: track.measure,
      onPointerMove: (event: PointerEvent) =>
        hover(track.offsetAtClient(event.nativeEvent.clientX)),
      onPointerLeave: () => hover(null),
    },
  };
}

interface ScrubOptions extends SeekPointerOptions {
  track: DragTrack;
  secAt: (offset: number | null) => number | null;
  setSec: (sec: number | null) => void;
}

interface Scrub {
  pan: GestureResponderHandlers;
  dragging: Readonly<RefObject<boolean>>;
}

function useScrub(options: ScrubOptions): Scrub {
  const { track, secAt, setSec, onScrub, onScrubCommit } = options;
  const dragging = useRef(false);
  const scrubTo = (offset: number | null) => {
    const sec = secAt(offset);
    if (sec != null) {
      dragging.current = true;
      onScrub(sec);
      setSec(sec);
    }
  };
  const stop = () => {
    dragging.current = false;
    setSec(null);
  };
  const pan = useTrackGesture(track, {
    onGrab: scrubTo,
    onMove: (offset) => scrubTo(dragging.current ? offset : null),
    onRelease: () => {
      if (dragging.current) {
        stop();
        onScrubCommit();
      }
    },
    onCancel: stop,
  });
  return { pan, dragging };
}
