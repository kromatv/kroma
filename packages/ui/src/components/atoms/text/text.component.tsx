import { useStyleScope } from '#ui/core/style-context';
import type { StyleScope } from '#ui/core/style-scope';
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
  type StyleDecl,
  sharedStyle,
  splitShorthand,
  TEXT_STYLE_PROPS,
  type TextLayoutProps,
  type TypeRole,
  themed,
  useBreakpointStep,
} from '#ui/core';
import { languageProps } from '#ui/lib/language/language-props';
import { isStaticText, StaticText } from '#ui/lib/host/static-text.component';
import { sizeFix } from './text-size-fix';

// Registered, not spread: a role read straight off the theme is a plain object,
// which react-native-web re-serialises onto every string it paints.
const typeStyles = themed((theme) => StyleSheet.create(theme.type as Record<TypeRole, TextStyle>));

const familyStyles = themed((theme) =>
  StyleSheet.create(
    Object.fromEntries(Object.entries(theme.fonts).map(([k, v]) => [k, { fontFamily: v }])),
  ),
);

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
  const paint = {
    variant,
    color,
    font,
    style,
    lines,
    onArt,
    grow: maxFontSizeMultiplier ?? undefined,
    split: splitShorthand(lang ? { ...props, ...languageProps(lang) } : props, TEXT_STYLE_PROPS),
  };
  // Only a string stating a value per breakpoint follows the design width, and
  // only it pays for a subscription; see <Box>.
  return paint.split.breakpoints === 0 ? (
    <PaintedText {...paint} step={0} />
  ) : (
    <FluidText {...paint} />
  );
}

function FluidText(paint: Readonly<FluidTextProps>) {
  const step = useBreakpointStep(paint.split.breakpoints);
  return <PaintedText {...paint} step={step} />;
}

interface FluidTextProps {
  variant: TypeRole;
  color: ColorToken | (string & {});
  font?: FontToken;
  style?: StyleProp<TextStyle>;
  lines?: number;
  onArt?: boolean;
  grow?: number;
  split: ReturnType<typeof splitShorthand>;
}

type PaintedTextProps = Readonly<FluidTextProps & { step: number }>;

function PaintedText(paint: PaintedTextProps) {
  const scope = useStyleScope();
  const flat = paint.style ? StyleSheet.flatten(paint.style) : undefined;
  const spec = activeTheme(scope.theme).typeSpec[paint.variant];
  return hostText({
    rest: paint.split.rest,
    style: paintStack(paint, flat, scope),
    lines: paint.lines,
    grow: paint.grow ?? growthCap(spec, flat?.fontSize),
  });
}

// Shared by identity per (colour, theme): a fresh `{ color }` per render would
// be a styleq miss for every string on the screen. The layout half is shared
// the same way, keyed on the split's canonical key, which the step joins only
// when the string actually states one.
function paintStack(
  { variant, color, font, style, lines, onArt, split, step }: PaintedTextProps,
  flat: TextStyle | undefined,
  scope: StyleScope,
): StyleProp<TextStyle> {
  const ink = sharedStyle(`txt:${color}`, { color }, scope);
  const key = split.breakpoints === 0 ? split.key : `${step}|${split.key}`;
  const layout = split.key
    ? sharedStyle(`txt:layout:${key}`, split.shorthand as StyleDecl, scope)
    : null;
  return [
    sharedStyle('txt:shrink', { flexShrink: 1 }, scope),
    (lines ?? 1) > 1 ? null : sharedStyle('txt:line-start', { textAlign: 'start' }, scope),
    typeStyles(scope.theme)[variant],
    font ? familyStyles(scope.theme)[font] : null,
    ink,
    onArt ? sharedStyle('txt:on-art', artHalo, scope) : null,
    layout,
    style,
    sizeFix(variant, flat, scope),
  ];
}

interface HostTextProps {
  rest: FluidTextProps['split']['rest'];
  style: StyleProp<TextStyle>;
  lines?: number;
  grow: number;
}

function hostText({ rest, style, lines, grow }: Readonly<HostTextProps>) {
  return isStaticText(rest) ? (
    <StaticText style={style} lines={lines} grow={grow} testID={rest.testID}>
      {rest.children}
    </StaticText>
  ) : (
    <RNText
      lineBreakStrategyIOS="hangul-word"
      maxFontSizeMultiplier={grow}
      {...rest}
      numberOfLines={lines}
      style={style}
    />
  );
}

export type { TextProps };
export { Text };
