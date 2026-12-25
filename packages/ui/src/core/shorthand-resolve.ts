// Resolving a shorthand bag into React Native longhands: which keys of a prop
// bag are shorthands at all, and what one declaration becomes at a breakpoint.
// The vocabulary those rules are written in is `shorthands.ts`.
//
// Pure: the breakpoint is an argument, never read from a store, so the same
// resolver serves a render and a build.

import type { ViewStyle } from 'react-native';
import { breakpointBits, valueAt } from '#ui/core/breakpoint-cascade';
import { conditionOf } from '#ui/core/conditions';
import {
  BOX_STYLE_PROPS,
  type BoxStyleProps,
  RULE_KEYS,
  RULES,
  type Rule,
  type TextLayoutProps,
} from '#ui/core/shorthands';
import { radiusValue } from '#ui/core/radius-value';
import { KROMA, type Theme } from '#ui/core/theme';
import type { FontToken, TypeRole } from '#ui/core/tokens';

// A breakpoint object and a transform are objects; everything else is a
// primitive. The primitive side is named explicitly so String() never meets
// an object.
function isPrimitive(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/**
 * Split a prop bag into the shorthands and everything else.
 *
 * Every consumer needs exactly this partition - <Box> and <Text> to tell a style
 * prop from a real host prop, a recipe to tell what needs resolving from what
 * passes through - so the rule for recognising a shorthand lives in one place.
 *
 * `key` says what the shorthands state, in the order the caller wrote them, for
 * whatever cache the caller keeps; it is empty when nothing needs resolving.
 */
export function splitShorthand(
  props: object,
  names: ReadonlySet<string> = BOX_STYLE_PROPS,
): {
  shorthand: Record<string, unknown>;
  rest: Record<string, unknown>;
  /** Whether any shorthand was found, so a caller can skip the resolver. */
  any: boolean;
  key: string;
  /** The breakpoints the bag names, 0 when it names none; see
   *  {@link breakpointBits}. */
  breakpoints: number;
} {
  const shorthand: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  let key = '';
  let breakpoints = 0;
  for (const [name, value] of Object.entries(props)) {
    if (!names.has(name)) {
      rest[name] = value;
    } else if (value !== undefined) {
      shorthand[name] = value;
      breakpoints |= breakpointBits(value);
      key += `${name}:${isPrimitive(value) ? value : JSON.stringify(value)};`;
    }
  }
  return { shorthand, rest, any: key !== '', key, breakpoints };
}

/**
 * Which breakpoints a whole declaration names, in its blocks and its values,
 * for a consumer that compiles one ahead of time (a recipe layer, a `styles()`
 * value) and has to know whether it belongs on the breakpoint axis at all.
 */
export function declaredBreakpoints(decl: object): number {
  let breakpoints = 0;
  for (const [name, value] of Object.entries(decl)) {
    const condition = conditionOf(name);
    if (!condition) {
      breakpoints |= breakpointBits(value);
    } else if (value) {
      breakpoints |= declaredBreakpoints(value) | ('step' in condition ? 1 << condition.step : 0);
    }
  }
  return breakpoints;
}

/** A declaration as it reads at one breakpoint, whichever of its keys state a
 *  value per breakpoint. */
export function atBreakpoint(decl: object, index: number): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [name, stated] of Object.entries(decl)) {
    flat[name] = valueAt(stated, index);
  }
  return flat;
}

function applyRule(out: Record<string, unknown>, rule: Rule, value: unknown, theme: Theme): void {
  if (typeof rule === 'string') {
    out[rule] = value;
  } else if (typeof rule === 'function') {
    Object.assign(out, rule(value, theme));
  } else if (Array.isArray(rule)) {
    for (const longhand of rule) {
      out[longhand] = value;
    }
  } else if (value) {
    Object.assign(out, rule);
  }
}

function applyShorthands(
  out: Record<string, unknown>,
  p: Readonly<BoxStyleProps & TextLayoutProps>,
  index: number,
  theme: Theme,
): void {
  for (const key of RULE_KEYS) {
    const raw = p[key];
    if (raw === undefined) {
      continue;
    }
    const value = valueAt(raw, index);
    if (value !== undefined) {
      applyRule(out, RULES[key], value, theme);
    }
  }
}

function applyCircleRadius(
  out: Record<string, unknown>,
  p: Readonly<BoxStyleProps>,
  index: number,
): void {
  if (valueAt(p.radius, index) !== 'circle') {
    return;
  }
  // A disc is half of ITSELF, so a stated side beats the clamped fallback.
  const height = valueAt(p.h, index);
  const stated = typeof height === 'number' ? height : valueAt(p.w, index);
  out.borderRadius = radiusValue('circle', typeof stated === 'number' ? stated : undefined);
}

/**
 * Resolves a prop bag into React Native longhands at a breakpoint. A bag
 * stating nothing per breakpoint resolves the same at every index.
 */
export function boxStyle(
  p: Readonly<BoxStyleProps>,
  index: number,
  theme: Theme = KROMA,
): ViewStyle {
  const out: Record<string, unknown> = {};
  applyShorthands(out, p, index, theme);
  if (p.radius !== undefined) {
    applyCircleRadius(out, p, index);
  }
  return out;
}

/**
 * The text half of the vocabulary. Only a style DECLARATION speaks it (a recipe
 * layer, a `styles()` value); it is deliberately not part of `BoxStyleProps`,
 * because a <Box> is a View and a View cannot paint type.
 */
export interface TextStyleProps {
  /** A whole type role, spread under the rest of the layer, so
   *  `{ text: 'label', fontSize: 13 }` is the label role at 13px. */
  text?: TypeRole;
  /** Font family by token name; wins over the family `text` brought in. */
  font?: FontToken;
}

/**
 * Resolves the text shorthands of one layer, consuming their keys, or nothing
 * if it has none. Membership-checked against the theme, not just typeof: a slot
 * that feeds a component's PROPS may carry a `text` of its own, and that one
 * must pass through untouched.
 */
export function textStyle(
  decl: Record<string, unknown>,
  theme: Theme = KROMA,
): Record<string, unknown> | undefined {
  const role = decl.text;
  const family = decl.font;
  const hasRole = typeof role === 'string' && role in theme.type;
  const hasFamily = typeof family === 'string' && family in theme.fonts;
  if (!hasRole && !hasFamily) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  if (hasRole) {
    Object.assign(out, theme.type[role as TypeRole]);
    delete decl.text;
  }
  if (hasFamily) {
    out.fontFamily = theme.fonts[family as FontToken];
    delete decl.font;
  }
  return out;
}
