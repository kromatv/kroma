import { useEffect, useRef, useState } from 'react';
import { type GestureResponderHandlers, PanResponder } from 'react-native';
import type { DragTrack } from '#ui/components/organisms/player/hooks/use-drag-track.hook';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { suppressSelection } from '#ui/lib/pointer/drag-select';

const NOOP = () => {};

export interface TrackGesture {
  /** Where on the track the finger landed, null until the track is measured. */
  onGrab: (offset: number | null) => void;
  onMove: (offset: number | null) => void;
  onRelease?: () => void;
  /** The system took the gesture over, so nothing was chosen. */
  onCancel?: () => void;
}

/** A finger or a mouse dragging along a track. The page selects no text until it
 * lets go or the track leaves the screen. The handlers never change identity. */
export function useTrackGesture(track: DragTrack, gesture: TrackGesture): GestureResponderHandlers {
  const allowSelection = useRef(NOOP);
  useEffect(() => () => allowSelection.current(), []);

  const grab = useStableCallback((locationX: number) => {
    allowSelection.current = suppressSelection();
    track.measure();
    gesture.onGrab(track.offsetOf(locationX));
  });
  const move = useStableCallback((locationX: number) => gesture.onMove(track.offsetOf(locationX)));
  const end = useStableCallback((then: (() => void) | undefined) => {
    allowSelection.current();
    allowSelection.current = NOOP;
    then?.();
  });
  const release = useStableCallback(() => end(gesture.onRelease));
  const cancel = useStableCallback(() => end(gesture.onCancel));

  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => grab(event.nativeEvent.locationX),
      onPanResponderMove: (event) => move(event.nativeEvent.locationX),
      onPanResponderRelease: release,
      onPanResponderTerminate: cancel,
    }),
  );
  return pan.panHandlers;
}
