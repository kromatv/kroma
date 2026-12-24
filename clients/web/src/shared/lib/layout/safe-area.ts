import type { ViewStyle } from 'react-native';

// A CSS `env()` string in a React Native style, which the types do not admit.
// The native spelling is `useSafeAreaInsets()`, and reaching for it means adding
// `react-native-safe-area-context` to this client and a provider at its root.
const topInset = (min: number): Record<string, string> => ({
  paddingTop: `max(${min}px, env(safe-area-inset-top))`,
});

/** Top padding that clears a phone's notch, never less than `min`. */
export const safeAreaTop = (min: number): ViewStyle => topInset(min);
