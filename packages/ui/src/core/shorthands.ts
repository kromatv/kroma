// The shorthand vocabulary: the short names a style may be authored in, and the
// rule table that turns them into plain React Native longhands. Resolving a bag
// THROUGH the table is `shorthand-resolve.ts`.
//
// One table serves every consumer - <Box>'s props, <Text>'s props and a recipe's
// declarations - so `bg: 'surface1'` means the same thing wherever it is written.
// Each entry is one of four rule shapes:
//
//   'width'                    rename: the value passes through under this key
//   ['paddingLeft', ...]       expand: the value lands under every key
//   { flexDirection: 'row' }   flag: the object applies when the value is truthy
//   (value) => ({ ... })       compute: tokens resolve against the active theme
//
// TABLE ORDER IS THE CASCADE. A later rule's longhands overwrite an earlier
// one's, which is what makes `{ p: 20, pt: 4 }` resolve most-specific-wins no
// matter how the caller ordered the keys. Adding a shorthand is adding a row.
//
// Sizes are plain numbers, because every screen is authored on the fixed
// 1920x1080 canvas (see <TvStage>), so a number IS the design's px value. Only
// what genuinely is a token takes a name - and those resolve through the active
// theme, so a theme's palette or corner language reaches every declaration.

import type { DimensionValue, ViewStyle } from 'react-native';
import { type ColorValue, color } from '#ui/core/color';
import { radiusValue } from '#ui/core/radius-value';
import { textAlignOf } from '#ui/core/text-align';
import type { RingToken, Theme } from '#ui/core/theme';
import type { ShadowToken } from '#ui/core/tokens/effects';
import { absoluteFill, type CornerValue } from '#ui/core/tokens/layout';

export type Spacing = DimensionValue;
export type Size = DimensionValue;
export type Align = NonNullable<ViewStyle['alignItems']>;
export type Justify = NonNullable<ViewStyle['justifyContent']>;

export interface BoxStyleProps {
  flex?: boolean | number;
  row?: boolean;
  wrap?: boolean;
  center?: boolean;
  align?: Align;
  justify?: Justify;
  self?: NonNullable<ViewStyle['alignSelf']>;
  shrink?: number;
  grow?: number;
  basis?: Size;
  gap?: Spacing;
  /** The gap along one axis only, for a wrapping row whose columns and rows
   *  breathe differently. Both are real React Native style keys, so they mean
   *  the same thing on every target. */
  gapX?: Spacing;
  gapY?: Spacing;
  /** How WRAPPED lines are packed against the cross axis. `align` positions the
   *  items inside their line; this positions the lines. */
  alignContent?: NonNullable<ViewStyle['alignContent']>;
  between?: boolean;

  w?: Size;
  h?: Size;
  minW?: Size;
  minH?: Size;
  maxW?: Size;
  maxH?: Size;
  aspect?: number;

  fill?: boolean;
  absolute?: boolean;
  top?: Size;
  end?: Size;
  bottom?: Size;
  start?: Size;
  z?: number;

  p?: Spacing;
  px?: Spacing;
  py?: Spacing;
  pt?: Spacing;
  pe?: Spacing;
  pb?: Spacing;
  ps?: Spacing;
  m?: Spacing;
  mx?: Spacing;
  my?: Spacing;
  mt?: Spacing;
  me?: Spacing;
  mb?: Spacing;
  ms?: Spacing;

  bg?: ColorValue;
  /** A radius token, a raw px value, or `'circle'`; see {@link CornerValue}. */
  radius?: CornerValue;
  border?: ColorValue;
  borderWidth?: number;
  shadow?: ShadowToken;
  /** The focus treatment, derived from the theme's accent. */
  ring?: RingToken;
  opacity?: number;
  overflow?: NonNullable<ViewStyle['overflow']>;
  /** Paints into its own stacking context, so a blend or a z-index inside cannot
   *  reach the page behind it. Browser targets only; native has no equivalent. */
  isolate?: boolean;
}

/** The rows a React Native <Text> honours: it lays ITSELF out, so the container
 *  rows (`row`, `gap`, `align`) and the surface paints (`bg`, `radius`, `border`)
 *  stay on <Box>. */
const TEXT_LAYOUT_ROWS = [
  'flex',
  'self',
  'shrink',
  'grow',
  'basis',
  'w',
  'h',
  'minW',
  'minH',
  'maxW',
  'maxH',
  'absolute',
  'top',
  'end',
  'bottom',
  'start',
  'z',
  'p',
  'px',
  'py',
  'pt',
  'pe',
  'pb',
  'ps',
  'm',
  'mx',
  'my',
  'mt',
  'me',
  'mb',
  'ms',
  'opacity',
] as const satisfies readonly (keyof BoxStyleProps)[];

/**
 * The text half of the layout vocabulary: what <Text> takes as props.
 *
 * `textAlign` is spelled in full because `align` already means `alignItems` on
 * <Box>, and one name means one role across the kit.
 */
export interface TextLayoutProps extends Pick<BoxStyleProps, (typeof TEXT_LAYOUT_ROWS)[number]> {
  textAlign?: TextAlign;
  /** Digits of one width, so a column of numbers lines up and a running time
   *  does not shake. */
  tabular?: boolean;
}

/** Text alignment by the writing direction: `start` is the left in English and
 *  the right in Arabic. */
export type TextAlign = 'auto' | 'start' | 'end' | 'center' | 'justify';

export type Rule =
  | string
  | readonly string[]
  | Readonly<Record<string, unknown>>
  | ((value: unknown, theme: Theme) => Readonly<Record<string, unknown>>);

/**
 * The `satisfies` below is what makes the interfaces and the table one source of
 * truth: a prop added to `BoxStyleProps` or `TextLayoutProps` and forgotten here
 * is a compile error. Without that link they drift silently and in two different
 * ways - <Box> and <Text> forward the unknown name to the host node as a DOM
 * attribute, and a recipe emits it verbatim as a bogus style key.
 */
export const RULES = {
  // First, so anything after can override an edge of it.
  fill: absoluteFill,

  flex: (v) => ({ flex: v === true ? 1 : v }),
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap' },
  center: { alignItems: 'center', justifyContent: 'center' },
  between: { justifyContent: 'space-between' },
  align: 'alignItems',
  justify: 'justifyContent',
  self: 'alignSelf',
  shrink: 'flexShrink',
  grow: 'flexGrow',
  basis: 'flexBasis',
  gap: 'gap',
  gapX: 'columnGap',
  gapY: 'rowGap',
  alignContent: 'alignContent',

  w: 'width',
  h: 'height',
  minW: 'minWidth',
  minH: 'minHeight',
  maxW: 'maxWidth',
  maxH: 'maxHeight',
  aspect: 'aspectRatio',

  absolute: { position: 'absolute' },
  top: 'top',
  end: 'end',
  bottom: 'bottom',
  start: 'start',
  z: 'zIndex',

  // Longhands only, never `padding`: React Native resolves shorthand vs
  // longhand by declaration order inside one object, so a `{ padding,
  // paddingTop }` pair is surprising. All, then axis, then side.
  p: ['paddingTop', 'paddingEnd', 'paddingBottom', 'paddingStart'],
  px: ['paddingStart', 'paddingEnd'],
  py: ['paddingTop', 'paddingBottom'],
  pt: 'paddingTop',
  pe: 'paddingEnd',
  pb: 'paddingBottom',
  ps: 'paddingStart',
  m: ['marginTop', 'marginEnd', 'marginBottom', 'marginStart'],
  mx: ['marginStart', 'marginEnd'],
  my: ['marginTop', 'marginBottom'],
  mt: 'marginTop',
  me: 'marginEnd',
  mb: 'marginBottom',
  ms: 'marginStart',

  bg: (v, theme) => ({ backgroundColor: color(v as string, theme) }),
  radius: (v, theme) => ({ borderRadius: radiusValue(v as CornerValue, undefined, theme) }),
  // Before `borderWidth`, so an explicit width always beats the hairline.
  border: (v, theme) => ({ borderColor: color(v as string, theme), borderWidth: 1 }),
  borderWidth: 'borderWidth',
  shadow: (v, theme) => ({ boxShadow: theme.shadow[v as ShadowToken] }),
  // Guarded: <Focusable> has its own boolean `ring` prop, and a spread bag must
  // not smuggle it in as a paint.
  ring: (v, theme) => (typeof v === 'string' ? { ...theme.ring[v as RingToken] } : {}),
  opacity: 'opacity',
  overflow: 'overflow',
  isolate: { isolation: 'isolate' },
  textAlign: (v) => ({ textAlign: textAlignOf(v) }),
  tabular: { fontVariant: ['tabular-nums'] },
} as const satisfies Record<keyof BoxStyleProps | keyof TextLayoutProps, Rule>;

const isKey = (key: string): key is keyof typeof RULES => Object.hasOwn(RULES, key);

const isFlag = (rule: Rule): rule is Readonly<Record<string, unknown>> =>
  typeof rule === 'object' && !Array.isArray(rule);

/** What a flag sets while it is on, `flexDirection: 'row'` for `row`; nothing
 *  for a key that is not a flag. */
export function flagStyle(key: string): Readonly<Record<string, unknown>> {
  const rule: Rule = isKey(key) ? RULES[key] : key;
  return isFlag(rule) ? rule : {};
}

export const RULE_KEYS = Object.keys(RULES) as (keyof typeof RULES)[];

/** The shorthand names as a lookup, shared by <Box>'s prop split and the
 *  resolver. */
export const BOX_STYLE_PROPS: ReadonlySet<string> = new Set(RULE_KEYS);

/** The subset <Text> speaks, in the table's own cascade order. */
export const TEXT_STYLE_PROPS: ReadonlySet<string> = new Set([
  ...TEXT_LAYOUT_ROWS,
  'textAlign',
  'tabular',
] as string[]);
