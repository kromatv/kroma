import { useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { LinearGradient } from 'expo-linear-gradient';
import type { StyleProp, ViewStyle } from 'react-native';
import { groundAt } from '#mobile/lib/theme';

const ORIGIN = { x: 0, y: 0 };
const ENDS = { down: { x: 0, y: 1 }, across: { x: 1, y: 0 } } as const;

export interface GroundRampProps {
  from: number;
  to: number;
  direction?: keyof typeof ENDS;
  style?: StyleProp<ViewStyle>;
}

/** The page ground going from alpha `from` to alpha `to`, top to bottom or left
 *  to right, and letting every touch through. */
export function GroundRamp({ from, to, direction = 'down', style }: Readonly<GroundRampProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  return (
    <LinearGradient
      pointerEvents="none"
      colors={[groundAt(scope, from), groundAt(scope, to)]}
      start={ORIGIN}
      end={ENDS[direction]}
      style={style}
    />
  );
}
