// React Native has these under an `experimental_` prefix, react-native-web under their CSS name
// (css.web.ts).

import type { ViewStyle } from 'react-native';

const STOP_AT_ZERO = /(\)|#[\da-f]+|[a-z]) 0(?=[,)])/gi;

/** A CSS gradient list as a background. A stop at `0` gets a unit: React Native drops the whole
 * list for one length without it. */
export function gradient(css: string): ViewStyle {
  return { experimental_backgroundImage: css.replace(STOP_AT_ZERO, '$1 0px') };
}

export function bgPosition(value: string): ViewStyle {
  return { experimental_backgroundPosition: value };
}

export function bgSize(value: string): ViewStyle {
  return { experimental_backgroundSize: value };
}

/** A CSS `mask-image` value, and a NO-OP on native: React Native has no mask at
 * any prefix, so a caller that wants a masked edge needs its own answer there
 * (see `row-mask.component.tsx`, which wraps the row in a masked view instead). */
export function maskImage(_css: string): ViewStyle {
  return {};
}

/** A CSS `backdrop-filter: blur(...)`, and a NO-OP on native: React Native has
 * no backdrop filter at any prefix, and a platform blur view is a dependency the
 * kit stays free of (old Tizen also composites blur on the CPU). */
export function backdropBlur(_px: number): ViewStyle {
  return {};
}

/** `backdropBlur` in the tone of a frost, and a NO-OP on native for the same
 * reason: a frost draws the shell's own blur or glass there. */
export function backdropFrost(_px: number): ViewStyle {
  return {};
}

/** A CSS `field-sizing: content`, and a NO-OP on native: React Native has no
 * such property, so <TextArea> measures itself through `onContentSizeChange`. */
export function fieldSizing(): ViewStyle {
  return {};
}

/** Promote a view to its own compositing layer; a no-op on native, where the OS
 * compositor already decides layers. Use it only where measured - a promoted
 * layer costs GPU memory. */
export function promote(): ViewStyle {
  return {};
}
