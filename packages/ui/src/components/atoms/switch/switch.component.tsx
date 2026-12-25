import { sharedStyle, styles, sv, useStyleScope } from '#ui/core';

import { Animated, type StyleProp, View, type ViewStyle } from 'react-native';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';

import { motion } from '#ui/core/tokens';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { useFlipMotion } from '#ui/lib/motion/flip-motion.hook';

const FLIP_MS = motion.duration.fast;

// Inside the declared width, because React Native sizes border-box. Left out of the run, the thumb
// stops 2px too far.
const edge = 1;

const track = {
  sm: { w: 46, h: 28, pad: 3, thumb: 20 },
  tv: { w: 64, h: 36, pad: 4, thumb: 26 },
} as const;

const travelOf = (size: SwitchSize) =>
  track[size].w - 2 * edge - 2 * track[size].pad - track[size].thumb;

const switchVariants = sv({
  base: {
    row: true,
    align: 'center',
    radius: 'pill',
    bg: 'tint/10',
    border: 'borderStrong',
    overflow: 'hidden',
    // Lifting the wash cannot be mistaken for the state, because the fill covers the track.
    ':hover': { bg: 'tint/18', border: 'tint/32' },
    ':disabled': { opacity: 0.5 },
  },
  variants: {
    size: {
      sm: { w: track.sm.w, h: track.sm.h, p: track.sm.pad },
      tv: { w: track.tv.w, h: track.tv.h, p: track.tv.pad },
    },
    /** Empty on purpose: the layers below draw it, and the workbench reads the axes from here. */
    checked: { true: {} },
    invalid: { true: { border: 'danger', ':hover': { border: 'danger' } } },
  },
  defaults: { size: 'sm', checked: false, invalid: false },
});

type SwitchSize = keyof typeof track;

const switchControl = defineControl('switch', {
  state: { checked: false },
  actions: { toggle: ({ checked }) => ({ checked: !checked }) },
});

interface SwitchProps extends Omit<
  FocusableProps,
  'children' | 'onPress' | 'style' | 'role' | 'checked'
> {
  /** Present: you own the state (controlled). Absent: the switch runs itself
   *  from `defaultChecked` and reports through `onCheckedChange`. */
  checked?: boolean;
  defaultChecked?: boolean;
  /** `details.cancel()` keeps the switch as it was. */
  onCheckedChange?: (next: boolean, details: ChangeDetails) => void;
  size?: SwitchSize;
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The on/off primitive. A television has no gestures, so it is a Focusable that
 *  toggles on Select rather than a draggable thumb, and the track fills amber so
 *  the state reads from three metres. */
function Switch({ size = 'sm', invalid = false, style, ...props }: Readonly<SwitchProps>) {
  const [{ checked, toggle }, focusProps] = useControl(switchControl, props);
  return (
    <Focusable
      {...focusProps}
      role="switch"
      checked={checked}
      onPress={toggle}
      sv={switchVariants}
      vars={{ size, checked, invalid }}
      style={style}
    >
      <Flip on={checked} travel={travelOf(size)} thumb={track[size].thumb} />
    </Focusable>
  );
}

interface SwitchFaceProps {
  checked: boolean;
  size?: SwitchSize;
  invalid?: boolean;
  style?: ViewStyle;
}

/**
 * The switch's visuals alone: the track, the amber fill and the sliding
 * thumb, with nothing pressable about them, for surfaces where the switch is
 * not its own control (a settings row that drives focus through its own list
 * navigation, where a `Focusable` switch would be a second stop the D-pad has
 * to fight past).
 */
function SwitchFace({ checked, size = 'sm', invalid = false, style }: Readonly<SwitchFaceProps>) {
  return (
    <View style={[switchVariants({ size, invalid }).root, style]}>
      <Flip on={checked} travel={travelOf(size)} thumb={track[size].thumb} />
    </View>
  );
}

// Two layers move because neither driver can animate a background colour. One value drives both,
// so neither arrives first.
function Flip({ on, travel, thumb }: Readonly<{ on: boolean; travel: number; thumb: number }>) {
  const scope = useStyleScope();

  const flip = useFlipMotion(on, travel, FLIP_MS);

  const face = sharedStyle(`switch:thumb:${thumb}`, { w: thumb, h: thumb, radius: 'pill' }, scope);
  return (
    <>
      <Animated.View style={[s.fill, flip.fill]} />
      <Animated.View style={[face, s.thumb, flip.slide]} />
    </>
  );
}

const s = styles({
  fill: { fill: true, bg: 'accent', radius: 'pill' },
  thumb: { bg: 'text' },
});

export type { SwitchFaceProps, SwitchProps, SwitchSize };
export { Switch, SwitchFace, switchVariants };
