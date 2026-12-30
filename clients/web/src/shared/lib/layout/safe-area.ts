import type { CSSProperties } from 'react';
import type { ViewStyle } from 'react-native';

// A CSS `env()` string, which React Native's types do not admit.
const topInset = (min: number): Record<string, string> => ({
  paddingTop: `max(${min}px, env(safe-area-inset-top))`,
});

/** Top padding that clears a phone's notch, never less than `min`. */
export const safeAreaTop = (min: number): ViewStyle => topInset(min);

/** What a page scrolls to stops under a phone's top bar, not behind it. */
export const CLEAR_OF_TOP_BAR: CSSProperties = {
  scrollMarginTop: 'calc(max(0.625rem, env(safe-area-inset-top)) + 4rem)',
};
