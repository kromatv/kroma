import { useWindowDimensions } from 'react-native';
import { useStyleScope } from './style-context';
import { activeTheme } from './theme';
import type { TypeRole } from './tokens/typography';
import { growthCap, textScale } from './type-scale';

/** The scale a string capped at `cap` is drawn at under the system text size,
 *  for a box that has to hold it. Re-renders when the person changes it. */
export function useTextScale(cap: number): number {
  return textScale(useWindowDimensions().fontScale, cap);
}

/** {@link useTextScale} for a string of `role`, set at `size` when its style
 *  resizes it, against the active theme. */
export function useTypeScale(role: TypeRole = 'body', size?: number): number {
  const scope = useStyleScope();
  return useTextScale(growthCap(activeTheme(scope.theme).typeSpec[role], size));
}
