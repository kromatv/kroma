import {
  activeTheme,
  type BoxStyleProps,
  radiusValue,
  type StyleScope,
  sharedStyle,
  style,
  styles,
  useStyleScope,
  useTheme,
} from '#ui/core';

import { Animated, type StyleProp, View, type ViewStyle } from 'react-native';

import { motion, type TypeRole, type TypeSpec } from '#ui/core/tokens';
import { useLoop } from '#ui/lib/motion/loop.hook';

/**
 * What the placeholder stands in for. `block` is a plain rounded rectangle sized
 * by the layout shorthands; `text` is a run of lines on a type role's rhythm;
 * `circle` takes `size` as its diameter; `poster` and `still` take the card
 * ratios (2:3 and 16:9) and only need a width.
 */
type SkeletonShape = 'block' | 'text' | 'circle' | 'poster' | 'still';

interface SkeletonProps extends BoxStyleProps {
  shape?: SkeletonShape;
  lines?: number;
  variant?: TypeRole;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

const PULSE_MS = motion.duration.slow * 4;

const GLYPH = 0.7;

const LAST_LINE = '60%';

const LAST = style({ width: LAST_LINE });

const boxOf = (box: BoxStyleProps, scope: StyleScope) =>
  sharedStyle(`skeleton:box:${JSON.stringify(box)}`, box, scope);

const rhythmOf = (leading: number, scope: StyleScope) =>
  sharedStyle(`skeleton:leading:${leading}`, { gap: leading, py: leading / 2 }, scope);

const barOf = (height: number, scope: StyleScope) =>
  sharedStyle(`skeleton:bar:${height}`, { height }, scope);

const CIRCLE = 40;

const s = styles({
  wash: { bg: 'wash' },
  line: { bg: 'wash', radius: 'pill' },
  block: { radius: 'sm' },
  poster: { aspect: 2 / 3, radius: 'xl' },
  still: { aspect: 16 / 9, radius: 'xl' },
});

function Skeleton({
  shape = 'block',
  lines = 1,
  variant = 'body',
  size = CIRCLE,
  style: placement,
  ...box
}: Readonly<SkeletonProps>) {
  const scope = useStyleScope();

  const theme = useTheme();
  const pulse = useLoop('pulse', PULSE_MS);

  if (shape === 'text') {
    const { bar, leading } = textRhythm(theme.typeSpec[variant]);
    return (
      <Animated.View style={[rhythmOf(leading, scope), boxOf(box, scope), placement, pulse]}>
        {Array.from({ length: lines }, (_, i) => (
          <View
            // oxlint-disable-next-line react/no-array-index-key -- fixed-length placeholder lines
            key={i}
            style={[s.line, barOf(bar, scope), lines > 1 && i === lines - 1 ? LAST : null]}
          />
        ))}
      </Animated.View>
    );
  }

  const shaped =
    shape === 'circle'
      ? {
          width: size,
          height: size,
          borderRadius: radiusValue('circle', size, activeTheme(scope.theme)),
        }
      : s[shape];

  return <Animated.View style={[s.wash, shaped, boxOf(box, scope), placement, pulse]} />;
}

function textRhythm(spec: TypeSpec): { bar: number; leading: number } {
  const { size, ratio } = spec;
  const bar = Math.round(size * GLYPH);
  return { bar, leading: Math.round(size * ratio) - bar };
}

export type { SkeletonProps, SkeletonShape };
export { Skeleton };
