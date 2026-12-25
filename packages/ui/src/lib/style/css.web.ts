import type { ViewStyle } from 'react-native';

export function gradient(css: string): ViewStyle {
  return { backgroundImage: css };
}

export function bgPosition(value: string): ViewStyle {
  return { backgroundPosition: value };
}

export function bgSize(value: string): ViewStyle {
  return { backgroundSize: value };
}

// A `backdrop-filter` samples the nearest backdrop root, so an ancestor with an opacity below 1, a
// mask, a filter, a blend mode, `contain: paint` or `will-change` leaves a <Frost> blind (measured
// on Chromium 141). A transform is safe: reveal one with `visibility` and a transform, never a
// fade.

/** A CSS `mask-image` value, e.g. `linear-gradient(to right, transparent, #000 32px)`.
 *  react-native-web writes it out with the `-webkit-` / `-moz-` / `-ms-` prefixes
 *  as well, which is what makes it land on the 2019 WebKits the TV shells run.
 *
 *  A masked element ISOLATES its backdrop: every `backdrop-filter` beneath it
 *  samples the mask's own layer instead of the page and renders as a flat wash.
 *  Do not mask an ancestor of a <Frost>; see the table above. */
export function maskImage(css: string): ViewStyle {
  return { maskImage: css } as ViewStyle;
}

/** A CSS `field-sizing: content`: the engine sizes the entry to its content, so
 *  a growing textarea costs neither a measure nor a re-render. Chromium has it;
 *  an older TV WebKit simply ignores it and the field keeps the height `rows`
 *  gave it. See css.ts for the native half. */
export function fieldSizing(): ViewStyle {
  return { fieldSizing: 'content' } as unknown as ViewStyle;
}

/** Give this view its own GPU layer, so an animation near it does not force it
 * to re-rasterize. `translateZ(0)` is the portable "own texture"; `willChange`
 * keeps the layer alive between animations instead of paying to rebuild it. See
 * css.ts for when this is worth it (and when it is not). */
export function promote(): ViewStyle {
  return { transform: 'translateZ(0)', willChange: 'transform' } as unknown as ViewStyle;
}

/** A CSS `backdrop-filter: blur(Npx)`, with the `-webkit-` spelling alongside
 * for the older TV WebKits. See css.ts for why native gets nothing. */
export function backdropBlur(px: number): ViewStyle {
  // A television blurs again whenever anything behind changes: 40 fps against 60 on a 2024
  // Samsung. The device setting (`settings.blur`) decides, not this function. A 2019 WebKit
  // ignores it.
  return backdropFilter(`blur(${px}px)`);
}

/** `backdropBlur` in the tone of the ground it is on (see `frostTone`): what a
 *  <Frost> wears. */
export function backdropFrost(px: number): ViewStyle {
  return backdropFilter(`blur(${px}px) var(--frost-tone, saturate(1))`);
}

function backdropFilter(filter: string): ViewStyle {
  return { backdropFilter: filter, WebkitBackdropFilter: filter } as unknown as ViewStyle;
}
