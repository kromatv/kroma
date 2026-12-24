import { KROMA, type Theme } from '#ui/core/theme';
// Authored declaration -> the canonical form the resolver merges. Runs once per
// declaration at module load, never per render, and once per build for the
// declarations the build compiles ahead of time: nothing here reads a store.

import { isStaticStyle, staticStates } from '#ui/core/atomic/static-style';
import { COLOR_KEYS, color } from '#ui/core/color';
import {
  atBreakpoint,
  boxStyle,
  declaredBreakpoints,
  splitShorthand,
  textStyle,
} from '#ui/core/shorthand-resolve';
import type { BoxStyleProps } from '#ui/core/shorthands';
import { STATE_KEYS, SV_STATES, type SvStateName } from '#ui/core/states';
import { BREAKPOINTS } from '#ui/core/tokens/layout';

export interface Split {
  rest: Record<string, unknown>;
  states: Partial<Record<SvStateName, Record<string, unknown>>>;
  declared: SvStateName[];
  breakpoints: number;
}

const STATE_NAMES: ReadonlySet<string> = new Set(SV_STATES);

const STATED: ReadonlySet<string> = new Set([...BREAKPOINTS, ...SV_STATES]);

// A value stated per interaction state, whatever it states per breakpoint
// beside it: an object whose keys are all conditions, at least one of them a
// state.
function perState(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return keys.every((key) => STATED.has(key)) && SV_STATES.some((state) => state in value);
}

type StateLayers = Partial<Record<SvStateName, Record<string, unknown>>>;

interface Sorted {
  authored: Record<string, unknown>;
  byState: StateLayers;
  explicit: Partial<Record<SvStateName, object>>;
}

function stateOf(key: string): SvStateName {
  if (!STATE_KEYS.has(key)) {
    throw new Error(
      `sv: unknown state "${key}". States are ${[...STATE_KEYS].join(', ')}; anything else a component can be in is a variant.`,
    );
  }
  return key.slice(1) as SvStateName;
}

function sortValue(key: string, value: unknown, into: Sorted): void {
  if (!perState(value)) {
    into.authored[key] = value;
    return;
  }
  const steps = Object.entries(value).filter(([name]) => !STATE_NAMES.has(name));
  if (steps.length > 0) {
    into.authored[key] = Object.fromEntries(steps);
  }
  for (const name of SV_STATES) {
    if (name in value) {
      into.byState[name] = { ...into.byState[name], [key]: value[name] };
    }
  }
}

function sortKeys(decl: object): Sorted {
  const sorted: Sorted = { authored: {}, byState: {}, explicit: {} };
  for (const [key, value] of Object.entries(decl)) {
    if (key.startsWith('_')) {
      const state = stateOf(key);
      if (value === undefined) {
        continue;
      }
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`sv: state "${key}" must be a style object.`);
      }
      sorted.explicit[state] = value;
    } else {
      sortValue(key, value, sorted);
    }
  }
  return sorted;
}

/**
 * Splits a declaration into its rest value and its per-state layers, normalising
 * each against the breakpoint at `index`. Throws on an unknown `_`-prefixed key:
 * TypeScript only guards those for an inline literal, and a layer built from a
 * variable would otherwise carry `_active` into the output as a style key React
 * Native silently ignores.
 *
 * A layer the build already compiled comes back as it is, its states read off
 * the compiled form.
 */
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
    return { rest: decl, states, declared: Object.keys(states) as SvStateName[], breakpoints: 0 };
  }
  const { authored, byState, explicit } = sortKeys(decl);
  const states: Split['states'] = {};
  const declared: SvStateName[] = [];
  let breakpoints = 0;
  for (const name of SV_STATES) {
    const stated = byState[name];
    const layer = explicit[name];
    if (!stated && !layer) {
      continue;
    }
    const merged = { ...stated, ...layer };
    breakpoints |= declaredBreakpoints(merged);
    states[name] = normalize(merged, index, theme);
    declared.push(name);
  }
  return {
    rest: normalize(authored, index, theme),
    states,
    declared,
    breakpoints: breakpoints | declaredBreakpoints(authored),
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
export function normalize(
  decl: object,
  index: number,
  theme: Theme = KROMA,
): Record<string, unknown> {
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
