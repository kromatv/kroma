import { StyleSheet, View } from 'react-native';
import { maskImage } from '#ui/lib/style/css';
import { easedStops } from './eased';
import type { SoftWipeProps } from './soft-wipe.component';

/** Whether a picture as wide as the page can come over another with a soft edge here. */
export const SOFT_WIPES = true;

/** A page-wide layer that reaches `soft` px past one side of the page and thins out to nothing there. */
export function SoftWipe({ soft, side, children }: Readonly<SoftWipeProps>) {
  const ramp = easedStops(0, soft).map(({ y, left }) => `rgba(0,0,0,${1 - left}) ${y}px`);
  const reach = side === 'left' ? { left: -soft } : { right: -soft };
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        reach,
        maskImage(`linear-gradient(to ${side === 'left' ? 'right' : 'left'}, ${ramp.join(', ')})`),
      ]}
    >
      {children}
    </View>
  );
}
