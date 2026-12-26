import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  type GestureResponderHandlers,
  type LayoutChangeEvent,
} from 'react-native';
import { clamp01 } from '#ui/components/atoms/progress';
import type { Size } from '#ui/lib/layout/size';
import { suppressSelection } from '#ui/lib/pointer/drag-select';
import { claimTouch, keptPan, panHandlers } from '#ui/lib/pointer/pan-gestures';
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

interface Grip {
  thumb: number;
  from: readonly number[];
}

const NOOP = () => {};

function fractionAlong(event: GestureResponderEvent, box: Size, options: SliderDragOptions) {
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

function useGrip(options: SliderDragOptions, box: RefObject<Size>) {
  const grip = useRef<Grip>({ thumb: 0, from: [] });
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
    options.onMove(withThumbAt(options.slider, grip.current.thumb, valueUnder(event)), 'drag');
  });
  const release = useStableCallback(() => {
    selection.drop();
    if (!sameValues(grip.current.from, options.slider.value)) {
      options.onCommit(options.slider.value);
    }
  });
  return { grab, move, release };
}

/** A press on the track takes the nearest thumb there and a drag carries it,
 *  each thumb held between its neighbours; the end of the gesture commits. */
export function useSliderDrag(options: SliderDragOptions): SliderDrag {
  const box = useRef<Size>({ width: 0, height: 0 });
  const { grab, move, release } = useGrip(options, box);
  const [pan] = useState(() =>
    keptPan({
      onStartShouldSetPanResponder: claimTouch,
      onMoveShouldSetPanResponder: claimTouch,
      onPanResponderGrant: grab,
      onPanResponderMove: move,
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
