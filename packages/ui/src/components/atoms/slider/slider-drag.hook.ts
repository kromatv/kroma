import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  type GestureResponderHandlers,
  type LayoutChangeEvent,
  PanResponder,
} from 'react-native';
import { clamp01 } from '#ui/components/atoms/progress';
import { suppressSelection } from '#ui/lib/pointer/drag-select';
import { panHandlers } from '#ui/lib/pointer/pan-gestures';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { SliderAxis } from './slider-keys';
import { nearestThumb, type SliderState, sameValues, valueAt, withThumbAt } from './slider-values';

interface SliderDragOptions {
  slider: SliderState;
  axis: SliderAxis;
  inset: number;
  disabled: boolean;
  onGrab: (thumb: number) => void;
  onMove: (next: readonly number[], reason: 'drag' | 'track') => void;
  onCommit: (values: readonly number[]) => void;
}

interface SliderDrag {
  handlers: GestureResponderHandlers | null;
  onLayout: (event: LayoutChangeEvent) => void;
}

interface Box2D {
  width: number;
  height: number;
}

interface Grip {
  thumb: number;
  from: readonly number[];
}

const NOOP = () => {};

function fractionAlong(event: GestureResponderEvent, box: Box2D, options: SliderDragOptions) {
  const vertical = options.axis.orientation === 'vertical';
  const run = (vertical ? box.height : box.width) - options.inset * 2;
  if (run <= 0) {
    return 0;
  }
  const { locationX, locationY } = event.nativeEvent;
  const along = clamp01(((vertical ? locationY : locationX) - options.inset) / run);
  return vertical || options.axis.direction === 'rtl' ? 1 - along : along;
}

function useSelectionBlock() {
  const release = useRef(NOOP);
  useEffect(() => () => release.current(), []);
  return {
    hold: () => {
      release.current = suppressSelection();
    },
    drop: () => {
      release.current();
      release.current = NOOP;
    },
  };
}

function useGrip(options: SliderDragOptions, box: RefObject<Box2D>) {
  const grip = useRef<Grip | null>(null);
  const selection = useSelectionBlock();
  const valueUnder = (event: GestureResponderEvent) =>
    valueAt(fractionAlong(event, box.current, options), options.slider);
  const grab = useStableCallback((event: GestureResponderEvent) => {
    selection.hold();
    const to = valueUnder(event);
    const thumb = nearestThumb(options.slider.value, to);
    grip.current = { thumb, from: options.slider.value };
    options.onGrab(thumb);
    options.onMove(withThumbAt(options.slider, thumb, to), 'track');
  });
  const move = useStableCallback((event: GestureResponderEvent) => {
    if (grip.current) {
      options.onMove(withThumbAt(options.slider, grip.current.thumb, valueUnder(event)), 'drag');
    }
  });
  const release = useStableCallback(() => {
    selection.drop();
    const held = grip.current;
    grip.current = null;
    if (held && !sameValues(held.from, options.slider.value)) {
      options.onCommit(options.slider.value);
    }
  });
  return { grab, move, release };
}

/** A press on the track takes the nearest thumb there and a drag carries it,
 *  each thumb held between its neighbours; the end of the gesture commits. */
export function useSliderDrag(options: SliderDragOptions): SliderDrag {
  const box = useRef<Box2D>({ width: 0, height: 0 });
  const { grab, move, release } = useGrip(options, box);
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: grab,
      onPanResponderMove: move,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    }),
  );
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    box.current = { width, height };
  };
  return { handlers: options.disabled ? null : panHandlers(pan), onLayout };
}
