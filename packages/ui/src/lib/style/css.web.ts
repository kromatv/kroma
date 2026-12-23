// Web half of css.ts: react-native-web passes these straight through to CSS
// under their standard names, with no `experimental_` prefix.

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

// A CSS `backdrop-filter` samples the nearest BACKDROP ROOT rather than the
// page, so an ancestor that forms one leaves every <Frost> beneath it blind and
// the surface reads as a flat wash. Measured on Chromium 141 over striped art:
//
//   opacity < 1        isolates   blind for the whole transition, then snaps
//                                 on at exactly 1 (the reveal glitch)
//   mask-image         isolates   blind permanently, at rest and in motion,
//                                 and a mask that paints nothing still counts
//   filter             isolates
//   mix-blend-mode     isolates
//   contain: paint     isolates
//   will-change        SAFE       promote() does not isolate
//   transform          SAFE       translateZ(0) does not isolate
//
// So a frosted surface may be promoted and moved freely, and must not be faded
// or masked. Reveal one with `visibility` and a transform rather than opacity.
// React Native has neither a backdrop filter nor a backdrop root.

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
  // A television pays for this one: a backdrop-filter is not paid once, it
  // re-blurs whenever anything BEHIND it changes, and a set composites that on
  // the CPU. A 2024 Samsung panel measured 40fps with the blur and 60 without.
  //
  // That is the viewer's call to make, not this function's: the frost is behind
  // a device setting (`settings.blur`), and hard-wiring the tier to off left
  // that switch with nothing to switch. A 2019 TV WebKit ignores the property
  // outright and keeps the plain wash either way.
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
