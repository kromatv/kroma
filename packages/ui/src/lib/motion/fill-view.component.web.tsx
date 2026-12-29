import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useDirection } from '#ui/lib/language/direction';
import type { FillViewProps } from './fill-view.component';

type CssFill = ViewStyle & {
  animationKeyframes?: Record<string, { transform: string }>[];
  animationTimingFunction?: string;
};

const FILLS: Record<'left' | 'right', CssFill> = {
  left: {
    transformOrigin: 'left',
    animationKeyframes: [{ '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } }],
    animationTimingFunction: 'linear',
  },
  right: {
    transformOrigin: 'right',
    animationKeyframes: [{ '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } }],
    animationTimingFunction: 'linear',
  },
};

const fills = StyleSheet.create(FILLS);

/** A bar that fills once from its start edge, without a script writing its frames. */
export function FillView({ ms, style }: Readonly<FillViewProps>) {
  const from = useDirection() === 'rtl' ? 'right' : 'left';
  const lasting: ViewStyle & { animationDuration: string } = { animationDuration: `${ms}ms` };

  return <View style={ms === 0 ? style : [style, fills[from], lasting]} />;
}
