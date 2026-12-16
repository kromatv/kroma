import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import type { ControlSize } from '#ui/lib/field/field-shell';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { useTDefault } from '#ui/services/i18n';
import { keyMove, remoteMove, type SliderAxis, type ThumbMove } from './slider-keys';
import type { ThumbFocus } from './slider-thumb-focus.hook';
import { fractionOf, type SliderState } from './slider-values';
import { GEOMETRY, thumbVariants } from './slider-variants';

type MoveThumb = (at: number, move: ThumbMove) => boolean;

export interface ThumbsOf {
  label: string;
  slider: SliderState;
  axis: SliderAxis;
  size: ControlSize;
  disabled: boolean;
  place: StyleProp<ViewStyle>;
  focus: ThumbFocus;
  onMove: MoveThumb;
}

function placeAt(fraction: number, orientation: GroupOrientation, size: ControlSize): ViewStyle {
  const at = `${fraction * 100}%` as const;
  const half = -GEOMETRY[size].thumb / 2;
  return orientation === 'vertical'
    ? { bottom: at, marginBottom: half }
    : { start: at, marginStart: half };
}

function keysOf(at: number, { axis, onMove }: ThumbsOf): ViewProps['onKeyDown'] {
  return (event) => {
    const move = keyMove(event.nativeEvent.key, axis);
    if (!move) {
      return;
    }
    event.preventDefault();
    if (onMove(at, move)) {
      event.stopPropagation();
    }
  };
}

function remoteOf(at: number, { axis, focus, onMove }: ThumbsOf): FocusableProps['onKey'] {
  return (direction) => {
    const move = focus.mirrored(at) ? null : remoteMove(direction, axis);
    return move ? onMove(at, move) : false;
  };
}

/** One thumb: a focus stop of its own, named for its place when it has company. */
export function SliderThumb({
  value,
  at,
  of,
}: Readonly<{ value: number; at: number; of: ThumbsOf }>) {
  const t = useTDefault();
  const { label, slider, axis, size } = of;
  const total = slider.value.length;
  const name = total > 1 ? t('slider.thumb', { label, position: at + 1, total }) : label;
  return (
    <Box
      style={[of.place, placeAt(fractionOf(value, slider), axis.orientation, size)]}
      onKeyDown={keysOf(at, of)}
    >
      <Focusable
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
        role="adjustable"
        label={name}
        value={{ min: slider.min, max: slider.max, now: value, orientation: axis.orientation }}
        disabled={of.disabled}
        onKey={remoteOf(at, of)}
        focusHandle={of.focus.handle(at)}
        ref={of.focus.host(at)}
        sv={thumbVariants}
        vars={{ size }}
      />
    </Box>
  );
}
