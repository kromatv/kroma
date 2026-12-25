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
  focusedAt: number | null;
  onScrub: (sec: number) => void;
  onScrubCommit: () => void;
  onAim?: (sec: number | null) => void;
}

interface SeekPointer {
  sec: number | null;
  track: DragTrack;
  handlers: ViewProps;
}

/** What a finger and a cursor do to the seek bar: a drag scrubs and commits as
 * it lets go, a hover only points. */
export function useSeekPointer(options: SeekPointerOptions): SeekPointer {
  const { segs, dur, focusedAt, onAim } = options;
  const track = useDragTrack();
  const [sec, setSec] = useState<number | null>(null);
  const pointerDriving = usePointerDriving();

  const secAt = (offset: number | null) =>
    offset === null || dur <= 0 ? null : secondAt(offset, segs, track.width);
  const { pan, dragging } = useScrub({ ...options, track, secAt, setSec });
  const hover = (offset: number | null) => {
    if (!dragging.current) {
      const pointedAt = secAt(offset);
      setSec(pointedAt);
      onAim?.(pointedAt);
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

function secondAt(offset: number, segs: readonly TrackSegment[], width: number): number | null {
  return width > 0 ? msAtOffset(Math.max(0, Math.min(width, offset)), segs, width) / 1000 : null;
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
