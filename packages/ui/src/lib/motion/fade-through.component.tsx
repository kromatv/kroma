import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { ease } from './ease';
import { GlideView } from './glide-view.component';
import { useReducedMotion } from './reduced-motion.hook';
import { useSettledValue } from './use-settled-value.hook';

const OUT_MS = 110;
const IN_MS = 180;

export interface FadeThroughProps<T> {
  /** What is shown: an id or an index, so new data for the same one changes in place. */
  value: T;
  style?: StyleProp<ViewStyle>;
  children: (value: T) => ReactNode;
}

/**
 * Shows one thing at a time. When `value` changes, what stood there fades out first, then the next fades in:
 * the two are never seen over each other.
 */
export function FadeThrough<T>({ value, style, children }: Readonly<FadeThroughProps<T>>) {
  const still = useReducedMotion();
  const settled = useSettledValue(value, OUT_MS);
  const shown = still ? value : settled;
  const leaving = !Object.is(shown, value);

  return (
    <GlideView
      opacity={leaving ? 0 : 1}
      ms={leaving ? OUT_MS : IN_MS}
      easing={ease.out}
      still={still}
      style={style}
    >
      {children(shown)}
    </GlideView>
  );
}
