import type { TextStyle, ViewStyle } from 'react-native';
import { type StyleScope, sharedStyle } from '#ui/core';
import { DEFAULT_STYLE_SCOPE } from '#ui/core/style-scope';
import { radius as cornerRadius } from '#ui/core/tokens';
import { edgeStyle } from '#ui/lib/player/subtitle-edge';
import {
  clampPct,
  MIN_TEXT_OPACITY,
  type SubFont,
  type SubSize,
  type SubtitleAppearance,
} from './subtitle-appearance';

const SIZE_PX: Record<SubSize, number> = { sm: 26, md: 36, lg: 48, xl: 62 };

/** The app's own UI face. `smallCaps` is a variant of it via `fontVariant`,
 * not a separate family. */
const UI_SANS = "'Hanken Grotesk', system-ui, sans-serif";

/** CEA-708's font styles mapped onto stacks a TV browser actually has, falling
 * back through generics: a television ships few fonts. */
const FONT_STACK: Record<SubFont, string> = {
  default: UI_SANS,
  monoSerif: "'Courier New', Courier, monospace",
  propSerif: "Georgia, 'Times New Roman', Times, serif",
  monoSans: "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
  propSans: "'Hanken Grotesk', Arial, Helvetica, sans-serif",
  casual: "'Comic Sans MS', 'Chalkboard SE', cursive",
  cursive: "'Apple Chancery', 'Brush Script MT', cursive",
  smallCaps: UI_SANS,
};

/** `#RRGGBB` + a 0–100 opacity as an rgba() the RN and DOM sides both take. */
export function withOpacity(hex: string, pct: number): string {
  const h = hex.replace('#', '');
  const n = Number.parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `rgba(${r}, ${g}, ${b}, ${clampPct(pct) / 100})`;
}

// Interned: the default appearance has no window, and the cue re-renders at
// playback cadence. A fresh `{}` each time defeats Box's own style caching.
const NO_WINDOW: ViewStyle = Object.freeze({});

/** The caption window's style: the band the cue block sits in. A ViewStyle,
 * not a TextStyle: RN's stricter native typings require it for a container. */
export function subtitleWindowStyle(
  style: SubtitleAppearance,
  scope: StyleScope = DEFAULT_STYLE_SCOPE,
): ViewStyle {
  if (style.windowOpacity <= 0) {
    return NO_WINDOW;
  }
  return sharedStyle(
    `subtitle:window:${style.windowColor}:${style.windowOpacity}`,
    {
      backgroundColor: withOpacity(style.windowColor, style.windowOpacity),
      paddingVertical: 6,
      paddingHorizontal: 18,
      borderRadius: cornerRadius.md,
    },
    scope,
  );
}

function backgroundStyle({ bgColor, bgOpacity }: SubtitleAppearance): TextStyle | null {
  return bgOpacity > 0
    ? {
        backgroundColor: withOpacity(bgColor, bgOpacity),
        paddingVertical: 4,
        paddingHorizontal: 16,
      }
    : null;
}

/** The text style for a subtitle line, from the viewer's appearance choice.
 * The edge treatment is the one piece that differs per platform (see
 * subtitle-edge.ts); everything else is one set of numbers. */
export function subtitleStyle(
  style: SubtitleAppearance,
  scope: StyleScope = DEFAULT_STYLE_SCOPE,
): TextStyle {
  const size = SIZE_PX[style.size];
  return sharedStyle(
    `subtitle:text:${JSON.stringify(style)}`,
    {
      // Folded into the colour, not node opacity: the node also carries the
      // background box, so `opacity` would dim it too, and the window (a
      // separate View) wouldn't dim at all. CEA-708 gives each layer its own opacity.
      color: withOpacity(style.color, Math.max(MIN_TEXT_OPACITY, style.opacity)),
      fontSize: size,
      fontWeight: '600',
      // React Native needs an absolute line height, not the design's 1.3 ratio.
      lineHeight: Math.round(size * 1.3),
      fontFamily: FONT_STACK[style.font],
      ...(style.font === 'smallCaps' ? { fontVariant: ['small-caps'] } : null),
      textAlign: 'center',
      borderRadius: cornerRadius.md,
      ...backgroundStyle(style),
      ...edgeStyle(style.edge),
    },
    scope,
  );
}
