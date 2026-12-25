import { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { type AnySv, activeTheme, sharedStyle } from '#ui/core';
import { useSv } from '#ui/core/recipe';
import { useStyleScope } from '#ui/core/style-context';
import { DEFAULT_STYLE_SCOPE, type StyleScope } from '#ui/core/style-scope';
import type { RingToken } from '#ui/core/theme';
import { controlLayers, dressControl } from '#ui/lib/press/control-dress';
import { coatOf } from '#ui/lib/style/coat-of';
import type { Resolve } from './focusable-types';

const NO_SLOTS = Object.freeze({ root: undefined }) as unknown as ReturnType<AnySv>;

function changesOf(base: object, next: object): ViewStyle | null {
  const out: Record<string, unknown> = {};
  let any = false;
  for (const [key, value] of Object.entries(next)) {
    if (Reflect.get(base, key) === value) {
      continue;
    }
    out[key] = value;
    any = true;
  }
  return any ? Object.freeze(out) : null;
}

const deltas = new WeakMap<object, WeakMap<object, ViewStyle | null>>();

/** What `next` changes about `base`, so a state coat can be layered over a
 *  caller's own style without reasserting everything underneath it. The same
 *  pair gives the same object, which the engine then compiles once. */
function deltaOf(base: object | undefined, next: object | undefined): ViewStyle | null {
  if (!base || !next || base === next) {
    return null;
  }
  const known = deltas.get(base) ?? new WeakMap<object, ViewStyle | null>();
  deltas.set(base, known);
  const held = known.get(next);
  if (held !== undefined) {
    return held;
  }
  const delta = changesOf(base, next);
  known.set(next, delta);
  return delta;
}

function statedBy(style: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(style)) {
    for (const one of style) {
      statedBy(one, keys);
    }
  } else if (style && typeof style === 'object') {
    for (const key of Object.keys(style)) {
      keys.add(key);
    }
  }
  return keys;
}

/** `delta` without what the caller's own `style` states, so a fill the caller
 *  chose holds while the control is pressed, the way it holds on hover. */
function under(delta: ViewStyle | null, style: StyleProp<ViewStyle>): ViewStyle | null {
  if (!delta || style == null) {
    return delta;
  }
  const stated = statedBy(style);
  const kept = Object.entries(delta).filter(([key]) => !stated.has(key));
  if (kept.length === Object.keys(delta).length) {
    return delta;
  }
  return kept.length > 0 ? Object.freeze(Object.fromEntries(kept)) : null;
}

function pair(a: StyleProp<ViewStyle>, b: StyleProp<ViewStyle>): StyleProp<ViewStyle> {
  if (a == null) {
    return b;
  }
  return b == null ? a : [a, b];
}

// A pair that keeps its identity while `a` and `b` keep theirs, so the native
// `splitBoxLayers` pass below is not re-run on every render.
const usePair = (a: StyleProp<ViewStyle>, b: StyleProp<ViewStyle>) =>
  useMemo(() => pair(a, b), [a, b]);

type RecipeInput = Pick<
  PaintInput,
  'recipe' | 'vars' | 'hovered' | 'focusVisible' | 'disabled' | 'inert' | 'canPress'
>;

function useRecipePaint({
  recipe: definition,
  vars,
  hovered,
  focusVisible,
  disabled,
  inert,
  canPress,
}: RecipeInput): { rest: ReturnType<AnySv>; resolve: Resolve } {
  const recipe = useSv(definition);
  const paint = (press: boolean): ReturnType<AnySv> =>
    recipe
      ? recipe(vars as never, { hover: !inert && hovered, focus: focusVisible, press, disabled })
      : NO_SLOTS;
  const rest = paint(false);
  return { rest, resolve: (pressed) => (pressed && canPress && !inert ? paint(true) : rest) };
}

interface PaintInput {
  recipe: AnySv | undefined;
  beneath: StyleProp<ViewStyle>;
  vars: unknown;
  style: StyleProp<ViewStyle>;
  hovered: boolean;
  focusVisible: boolean;
  disabled: boolean;
  inert: boolean;
  canPress: boolean;
  actionable: boolean;
}

/** Resolves the recipe and what the caller's style states into the styles a
 *  form paints with: `dressed` for the rest state, the rest per interaction. */
function useFocusablePaint({ beneath, style, actionable, ...input }: PaintInput) {
  const scope = useStyleScope();
  const { rest, resolve } = useRecipePaint(input);

  // The recipe paints the control through its `root` slot, under the caller's
  // own `style` so a one-off override still wins.
  const painted = usePair(usePair(beneath, rest.root), style);
  // Only what the press ADDS, not the whole root: the press coat lands after the
  // caller's `style`, so re-applying the resolved root there would revert a
  // one-off override for as long as the finger is down.
  const pressDelta = under(deltaOf(rest.root, resolve(true).root), style);
  const paintedPressed = input.canPress ? pair(pressDelta, coatOf(style, 'press')) : null;

  // Native renders the control as two views, so the half of the style that says
  // how the parent places this control has to ride on the outer one; the web
  // targets have a single view and keep the style whole.
  const layers = controlLayers(painted, scope);

  // Under `painted`, never over it: a control that states its own cursor - a
  // resize seam asking for `col-resize` - has to keep it.
  const dressed = dressControl(painted, input.disabled, actionable);

  return {
    dressed,
    disabledStyle: coatOf(style, 'disabled'),
    focusedStyle: coatOf(style, 'focus'),
    hoveredStyle: coatOf(style, 'hover'),
    layers,
    paintedPressed,
    resolve,
    rest,
  };
}

const focusRing = (token: RingToken, scope: StyleScope = DEFAULT_STYLE_SCOPE) =>
  sharedStyle(`focusable:ring:${token}`, { ...activeTheme(scope.theme).ring[token] }, scope);

function useFocusRing(token: RingToken) {
  const scope = useStyleScope();
  return focusRing(token, scope);
}

export { focusRing, useFocusablePaint, useFocusRing };
