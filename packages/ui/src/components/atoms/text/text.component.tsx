// Typed text. In CSS, `body { color; font-family }` cascades into every
// descendant; in React Native it does NOT, so a bare <Text> would render as
// black 14px system font. Every string in the app goes through this component,
// which resolves a design type role and a palette colour, both off the active
// theme, so a swap repaints every string.

import {
  Text as RNText,
  type TextProps as RNTextProps,
  type StyleProp,
  StyleSheet,
  type TextStyle,
} from 'react-native';
import {
  activeTheme,
  artHalo,
  type ColorToken,
  type FontToken,
  growthCap,
  sharedStyle,
  splitShorthand,
  TEXT_STYLE_PROPS,
  type TextLayoutProps,
  type TypeRole,
  useBreakpointStep,
} from '#ui/core';
import { useStyleScope } from '#ui/core/style-context';
import type { StyleScope } from '#ui/core/style-scope';
import { languageProps } from '#ui/lib/language/language-props';
import { type HostPlace, useHostPlace } from '#ui/lib/host/host-place.hook';
import { isStaticText, staticText } from '#ui/lib/host/static-text';
import { followsGroup } from '#ui/lib/style/coat-of';
import { useGroupCoats } from '#ui/lib/style/group-coats.hook';
import { sizeFix } from './text-size-fix';

interface TextProps extends Omit<RNTextProps, 'style' | 'role'>, TextLayoutProps {
  /** Design type role. Defaults to `body`. (Named `variant`, not `role`, which
   *  React Native already uses for the ARIA role.) */
  variant?: TypeRole;
  /** Palette token, or any raw colour string for a one-off (the design uses a
   *  few literal rgba washes that are not tokens). Defaults to `text`. */
  color?: ColorToken | (string & {});
  /** Overrides the family the role names, keeping its size, weight and rhythm.
   *  This is how a version string or a URL is set in `mono`. */
  font?: FontToken;
  /** Escape hatch for what the vocabulary does not name, merged last. Type is
   *  not one of those things: a size or a weight here is a missing role. */
  style?: StyleProp<TextStyle>;
  /** Clamp to N lines with an ellipsis (the RN spelling of line-clamp). */
  lines?: number;
  /** The BCP 47 tag of the language the text is in, where it is not the
   *  interface's: it picks the glyphs (Japanese and Chinese draw some Han
   *  characters apart) and the voice a screen reader uses. */
  lang?: string;
  /** Set on artwork: a soft dark halo under the glyphs (`artHalo`) keeps the
   *  string legible when the picture behind it is light. */
  onArt?: boolean;
}

function Text({
  variant = 'body',
  color = 'text',
  font,
  style,
  lines,
  lang,
  onArt,
  maxFontSizeMultiplier,
  ...props
}: Readonly<TextProps>) {
  const scope = useStyleScope();
  const host = useHostPlace();
  const split = splitShorthand(
    lang ? { ...props, ...languageProps(lang) } : props,
    TEXT_STYLE_PROPS,
  );
  const grow = maxFontSizeMultiplier ?? undefined;
  const paint = { variant, color, font, style, lines, onArt, grow, split };
  // Only a string that follows the design width or the control around pays for a
  // subscription; see <Box>.
  return split.breakpoints !== 0 || followsGroup(style) ? (
    <LiveText {...paint} />
  ) : (
    paintedText(paint, { step: 0, scope, host })
  );
}

interface TextPaint extends Pick<TextProps, 'font' | 'style' | 'lines' | 'onArt'> {
  variant: TypeRole;
  color: ColorToken | (string & {});
  grow?: number;
  split: ReturnType<typeof splitShorthand>;
}

function LiveText(paint: Readonly<TextPaint>) {
  const scope = useStyleScope();
  const host = useHostPlace();
  const step = useBreakpointStep(paint.split.breakpoints);
  const style = [paint.style, useGroupCoats(paint.style)];
  return paintedText({ ...paint, style }, { step, scope, host });
}

interface TextPlace {
  step: number;
  scope: StyleScope;
  host: HostPlace;
}

function paintedText(paint: Readonly<TextPaint>, { step, scope, host }: TextPlace) {
  const { variant, style, lines, split } = paint;
  const stated = style ? StyleSheet.flatten(style) : undefined;
  const spec = activeTheme(scope.theme).typeSpec[variant];
  const { rest } = split;
  const painted = [typeStyle(paint, step, scope), style, sizeFix(variant, stated, scope)];
  const growth = paint.grow ?? growthCap(spec, stated?.fontSize);
  if (isStaticText(rest, host, stated)) {
    return staticText({ ...rest, style: painted, lines, growth }, host);
  }
  return (
    <RNText
      lineBreakStrategyIOS="hangul-word"
      maxFontSizeMultiplier={growth}
      {...rest}
      numberOfLines={lines}
      style={painted}
    />
  );
}

function typeStyle(
  { variant, color, font, lines, onArt, split }: Readonly<TextPaint>,
  step: number,
  scope: StyleScope,
): StyleProp<TextStyle> {
  const wraps = (lines ?? 1) > 1;
  const key = `txt:${variant}|${color}|${font}|${wraps}|${onArt}|${step}|${split.key}`;
  return sharedStyle(
    key,
    {
      text: variant,
      ...(font && { font }),
      color,
      ...(onArt && artHalo),
      shrink: 1,
      ...(!wraps && { textAlign: 'start' }),
      ...split.shorthand,
    },
    scope,
  );
}

export type { TextProps };
export { Text };
