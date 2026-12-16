import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useSv } from '#ui/core';
import { type ChangeDetails, type ControlOf, useControl } from '#ui/lib/control';
import { useDirection } from '#ui/lib/language/direction';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { GESTURE_SURFACE } from '#ui/lib/pointer/gesture-surface';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { sliderControl, type SliderReason } from './slider-control';
import { useSliderDrag } from './slider-drag.hook';
import type { SliderAxis, ThumbMove } from './slider-keys';
import { SliderThumb, type ThumbsOf } from './slider-thumb.component';
import { useThumbFocus } from './slider-thumb-focus.hook';
import {
  fractionOf,
  placed,
  type SliderState,
  sameValues,
  steppedBy,
  withThumbAt,
} from './slider-values';
import { GEOMETRY, sliderVariants } from './slider-variants';

interface SliderProps {
  /** Present: you own the values (controlled), one per thumb. Absent: the
   *  slider runs itself from `defaultValue`. */
  value?: readonly number[];
  /** One entry per thumb; a single thumb at `min` when absent. */
  defaultValue?: readonly number[];
  /** Every move: `details.reason` is `drag` or `track` for a pointer, and
   *  `increment`, `decrement` or `moveThumb` for a key. */
  onValueChange?: (next: readonly number[], details: ChangeDetails<SliderReason>) => void;
  /** Where the hand let go: the end of a drag or of a press on the track, and
   *  every key that moved a thumb. */
  onValueCommit?: (value: readonly number[]) => void;
  /** Defaults to 0. */
  min?: number;
  /** Defaults to 100. */
  max?: number;
  /** The grain every value snaps to, counted from `min`; defaults to 1. Page Up
   *  and Page Down move ten of them. */
  step?: number;
  /** A vertical slider runs from `min` at the bottom and is 160 tall unless
   *  `style` says otherwise. Defaults to `horizontal`. */
  orientation?: GroupOrientation;
  /** The shell size, defaulting to the app's (`KitProvider`): the slider is as
   *  tall as a field of that size. */
  size?: ControlSize;
  disabled?: boolean;
  /** Names the slider to assistive tech; nothing draws it. With several thumbs,
   *  each is named for its place: "Price, 2 of 2". */
  label: string;
  style?: StyleProp<ViewStyle>;
}

type SliderControl = ControlOf<typeof sliderControl>;

type Commit = SliderProps['onValueCommit'];

type Own = Pick<SliderProps, 'size' | 'onValueCommit'> &
  Required<Pick<SliderProps, 'orientation' | 'disabled'>>;

type ControlledProps = Omit<SliderProps, keyof Own | 'label' | 'style'>;

function stateOf(control: SliderControl): SliderState {
  const { min, max, step } = control;
  return { min, max, step, value: placed(control) };
}

function runMove(control: SliderControl, thumb: number, move: ThumbMove): boolean {
  if ('end' in move) {
    return control.moveThumb(thumb, control[move.end]);
  }
  return move.steps > 0
    ? control.increment(thumb, move.steps)
    : control.decrement(thumb, -move.steps);
}

function targetOf(state: SliderState, thumb: number, move: ThumbMove): readonly number[] {
  return 'end' in move
    ? withThumbAt(state, thumb, state[move.end])
    : steppedBy(state, thumb, move.steps);
}

function keyMoves(control: SliderControl, commit: Commit) {
  return (thumb: number, move: ThumbMove): boolean => {
    const moved = runMove(control, thumb, move);
    if (moved) {
      commit?.(targetOf(stateOf(control), thumb, move));
    }
    return moved;
  };
}

function rangeAt(state: SliderState, orientation: GroupOrientation): ViewStyle {
  const { value } = state;
  const from = value.length > 1 ? fractionOf(value[0] ?? state.min, state) : 0;
  const to = fractionOf(value.at(-1) ?? state.min, state);
  const lead = `${from * 100}%` as const;
  const tail = `${(1 - to) * 100}%` as const;
  return orientation === 'vertical' ? { bottom: lead, top: tail } : { start: lead, end: tail };
}

function useSlider(props: ControlledProps, own: Own) {
  const [control] = useControl(sliderControl, props);
  const defaults = useEntryDefaults();
  const size = own.size ?? defaults.size;
  const axis: SliderAxis = { orientation: own.orientation, direction: useDirection() };
  const slider = stateOf(control);
  const focus = useThumbFocus();
  const drag = useSliderDrag({
    slider,
    axis,
    inset: GEOMETRY[size].thumb / 2,
    disabled: own.disabled,
    onGrab: focus.focus,
    onMove: (next, reason) => {
      if (!sameValues(next, slider.value)) {
        control.setValue(next, reason);
      }
    },
    onCommit: (next) => own.onValueCommit?.(next),
  });
  return { slider, axis, size, focus, drag, onMove: keyMoves(control, own.onValueCommit) };
}

/** Picks a number, or a range of them, on a track. Each thumb is one focus stop:
 *  the arrows along the track step it (mirrored right to left), Page Up and Page
 *  Down, Home and End where a keyboard has them; a pointer or a finger drags it,
 *  and a press on the track takes the nearest thumb there. Thumbs never cross. */
function Slider({
  label,
  orientation = 'horizontal',
  size,
  disabled = false,
  onValueCommit,
  style,
  ...props
}: Readonly<SliderProps>) {
  const { drag, ...thumbs } = useSlider(props, { orientation, size, disabled, onValueCommit });
  const slots = useSv(sliderVariants)({ size: thumbs.size, orientation, disabled });
  const shared: ThumbsOf = { ...thumbs, label, disabled, place: slots.place };
  return (
    <Box style={[slots.root, style]}>
      <Box {...drag.handlers} {...GESTURE_SURFACE} onLayout={drag.onLayout} style={slots.hit}>
        <Box pointerEvents="none" style={slots.lane}>
          <Box style={slots.track}>
            <Box style={[slots.range, rangeAt(thumbs.slider, orientation)]} />
          </Box>
          {thumbs.slider.value.map((value, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- a thumb is its place in the list: the values move, the places do not.
            <SliderThumb key={at} value={value} at={at} of={shared} />
          ))}
        </Box>
      </Box>
    </Box>
  );
}

export type { SliderProps };
export { Slider, sliderVariants };
