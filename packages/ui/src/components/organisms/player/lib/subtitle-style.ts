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

const UI_SANS = "'Hanken Grotesk', system-ui, sans-serif";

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

// Shared: the cue re-renders with playback, and a fresh `{}` each time defeats Box's style cache.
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
      // In the color, not the node's opacity, which would dim the background box too: CEA-708
      // gives each layer its own.
      color: withOpacity(style.color, Math.max(MIN_TEXT_OPACITY, style.opacity)),
      fontSize: size,
      fontWeight: '600',
      // React Native needs an absolute line height.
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
