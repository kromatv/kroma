import { Box, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { rampTo } from '#mobile/lib/ramp';
import { groundAt } from '#mobile/lib/theme';

const ENDS = { down: 'bottom', across: 'right' } as const;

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

  const ramp = rampTo(ENDS[direction], [groundAt(scope, from), groundAt(scope, to)]);

  return <Box pointerEvents="none" style={[ramp, style]} />;
}
