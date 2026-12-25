// Authored declaration -> the canonical form the resolver merges. Runs once per
// declaration at module load, never per render, and once per build for the
// declarations the build compiles ahead of time: nothing here reads a store.

import { isStaticStyle, staticStates } from '#ui/core/atomic/static-style';
import { COLOR_KEYS, color } from '#ui/core/color';
import { COAT_NAMES, type CoatName } from '#ui/core/conditions';
import {
  atBreakpoint,
  boxStyle,
  declaredBreakpoints,
  splitShorthand,
  textStyle,
} from '#ui/core/shorthand-resolve';
import { type BoxStyleProps, flagStyle } from '#ui/core/shorthands';
import { type Layer, sortDeclaration } from '#ui/core/sort-declaration';
import { KROMA, type Theme } from '#ui/core/theme';

type Values = Record<string, unknown>;

export interface Split {
  rest: Values;
  states: Partial<Record<CoatName, Values>>;
  declared: CoatName[];
  breakpoints: number;
}

const namesIn = (states: Split['states']) => COAT_NAMES.filter((name) => states[name]);

const reachedAt = (layers: readonly Layer[], index: number) =>
  layers.filter(({ from }) => from <= index).sort((a, b) => a.from - b.from);

const DISC = ['radius', 'w', 'h'];

// A disc's corner is half of its own side, so a layer that changes one of the
// three says all of them.
function withDisc(own: Values, disc: Values): Values {
  for (const key of DISC) {
    disc[key] = own[key] ?? disc[key];
  }
  return disc.radius === 'circle' ? { ...own, ...disc } : own;
}

// A flag a wider layer turns off takes back what a narrower one turned on.
function turnOff(own: Values, out: Values): void {
  for (const [key, value] of Object.entries(own)) {
    for (const [longhand, set] of value === false ? Object.entries(flagStyle(key)) : []) {
      if (out[longhand] === set) {
        Reflect.deleteProperty(out, longhand);
      }
    }
  }
}

// Each layer speaks longhand before the next is laid over it. The type role is
// read off all of them at once, under every size and weight stated beside it.
function cascade(layers: readonly Layer[], index: number, theme: Theme): Values {
  const reached = reachedAt(layers, index);
  const [only] = reached;
  if (only && reached.length === 1) {
    return normalize(only.values, index, theme);
  }
  const out: Values = {};
  const disc: Values = {};
  let role: Values = {};
  for (const { values } of reached) {
    const { text, ...own } = atBreakpoint(values, index);
    role = text === undefined ? role : { text };
    turnOff(own, out);
    Object.assign(out, normalize(withDisc(own, disc), index, theme));
  }
  return { ...normalize(role, index, theme), ...out };
}

/**
 * Splits a declaration into what always holds and what each state changes,
 * both as they read at the breakpoint at `index`. Throws on a condition no
 * style knows: TypeScript only guards those for an inline literal, and a layer
 * built from a variable would otherwise carry it into the output as a style key
 * React Native silently ignores.
 *
 * A layer the build already compiled comes back as it is, its states read off
 * the compiled form.
 */
export function split(decl: object, index: number, theme?: Theme): Split;
export function split(decl: object | undefined, index: number, theme?: Theme): Split | undefined;
export function split(
  decl: object | undefined,
  index: number,
  theme: Theme = KROMA,
): Split | undefined {
  if (!decl) {
    return undefined;
  }
  if (isStaticStyle(decl)) {
    const states = staticStates(decl);
    return { rest: decl, states, declared: namesIn(states), breakpoints: 0 };
  }
  const { rest, states: stated } = sortDeclaration(decl);
  const states: Split['states'] = {};
  for (const name of COAT_NAMES) {
    const layers = stated[name];
    if (layers) {
      states[name] = cascade(layers, index, theme);
    }
  }
  return {
    rest: cascade(rest, index, theme),
    states,
    declared: namesIn(states),
    breakpoints: declaredBreakpoints(decl),
  };
}

/**
 * Rewrites one layer into React Native longhands, resolving shorthands, colours
 * and, against the breakpoint at `index`, any value stated per breakpoint.
 *
 * Per LAYER, which is what makes merging correct: merging authored keys would
 * leave `{ px: 18 }` and `{ p: 12 }` both alive, and the resolver would then
 * pick by specificity rather than by order, so an earlier base would beat a
 * later variant. Once every layer speaks longhand, `Object.assign` is the
 * conflict resolution - last write wins, per property, like CSS.
 *
 * A layer the build already compiled is its own canonical form.
 */
export function normalize(decl: object, index: number, theme: Theme = KROMA): Values {
  if (isStaticStyle(decl)) {
    return decl;
  }
  const { shorthand, rest, any } = splitShorthand(atBreakpoint(decl, index));
  // Text before colour: `text` may bring keys the loop below never touches, and
  // consuming `text`/`font` first keeps them out of the colour pass entirely.
  const type = textStyle(rest, theme);
  for (const key of Object.keys(rest)) {
    const value = rest[key];
    if (COLOR_KEYS.has(key) && typeof value === 'string') {
      rest[key] = color(value, theme);
    }
  }
  if (!any && !type) {
    return rest;
  }
  // Shorthands first, the role's bundle under them, so a longhand in the same
  // layer wins over both.
  return { ...type, ...boxStyle(shorthand as BoxStyleProps, index, theme), ...rest };
}
