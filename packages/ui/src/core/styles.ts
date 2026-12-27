// Reusable styles that are not a variant of anything.
//
// `sv` covers a component's design: what changes with a prop or a state.
// This covers the rest: the shapes a file reuses, which had no home but a
// module constant.

import { use } from 'react';
import { type StyleProp, StyleSheet } from 'react-native';
import { breakpointIndex } from '#ui/core/breakpoint';
import { stepAt } from '#ui/core/breakpoint-cascade';
import { normalize, split } from '#ui/core/normalize';
import { declaredBreakpoints } from '#ui/core/shorthand-resolve';
import { stabilise } from '#ui/core/stabilise';
import { BreakpointIndexContext, useStyleScope } from '#ui/core/style-context';
import { DEFAULT_STYLE_SCOPE, type StyleScope, scopedCache } from '#ui/core/style-scope';
import { activeTheme, type Theme, themedCache, themeVersion } from '#ui/core/theme';
import type { AnyStyle, EntryDecl, StyleDecl } from '#ui/core/types';

/** A resolved set of styles, by the names it was declared under. */
export type Styles<N extends string> = { readonly [K in N]: AnyStyle };

const RESOLVE = Symbol('scoped-styles');
const MASK = Symbol('style-breakpoints');

type StyleBinding<N extends string> = Styles<N> & {
  readonly [RESOLVE]?: (scope: StyleScope, version?: number, index?: number) => Styles<N>;
  readonly [MASK]?: number;
};

/**
 * Resolve a named set of styles, once per theme, on first use - and once more
 * per breakpoint the set actually names, which is never for a set that names
 * none.
 *
 * Shaped like `StyleSheet.create` so it reads the way React Native already
 * does, but speaking the kit's vocabulary: shorthands, colour tokens with their
 * `/NN` alpha suffix, and a block for each condition that changes the entry:
 *
 *   const s = styles({
 *     card: { p: 12, bg: 'surface1', ':hover': { bg: 'surface2' }, '@md': { p: 16 } },
 *     title: { color: 'text', 'group:hover': { color: 'accent' } },
 *   });
 *
 *   <Focusable style={s.card}><Text style={s.title}>Dune</Text></Focusable>
 *
 * `':hover'` is a state of the control that wears the entry, `'@md'` a screen size
 * and wider, `'group:hover'` a state of the control around. A state goes inside a
 * screen size, never around one.
 *
 * Each value is registered, so react-native-web compiles it to atomic CSS
 * classes shared with every other style that declares the same thing, rather
 * than re-serialising it onto each element.
 *
 * A component reads the set as it is written, and follows the theme and the
 * breakpoints of the styling root around it: the build binds the read. A
 * function outside a component takes the scope and calls `resolveStyles`.
 */
export function styles<const N extends string>(
  decls: { readonly [K in N]: EntryDecl },
  owner: StyleScope = DEFAULT_STYLE_SCOPE,
): Styles<N> {
  const owners = new WeakMap<StyleScope, { at: number; step: number; built: Styles<N> }>();
  const sheet = Object.entries<EntryDecl>(decls);
  let mask: number | undefined;
  const steps = () => {
    mask ??= sheet.reduce((bits, [, decl]) => bits | declaredBreakpoints(decl), 0);
    return mask;
  };
  const resolve = (
    scope: StyleScope,
    at = themeVersion(scope.theme),
    index = breakpointIndex(scope.breakpoints),
  ): Styles<N> => {
    const step = stepAt(steps(), index);
    const cached = owners.get(scope);
    if (cached?.at === at && cached.step === step) {
      return cached.built;
    }
    const resolved: Record<string, AnyStyle> = {};
    for (const [name, decl] of sheet) {
      resolved[name] = entry(decl, index, activeTheme(scope.theme));
    }
    const built = resolved as Styles<N>;
    owners.set(scope, { at, step, built });
    return built;
  };
  const binding: Record<PropertyKey, unknown> = {};
  for (const [name] of sheet) {
    Object.defineProperty(binding, name, {
      enumerable: true,
      get: () => Reflect.get(resolve(owner), name),
    });
  }
  Object.defineProperty(binding, RESOLVE, { value: resolve });
  Object.defineProperty(binding, MASK, { get: steps });
  return Object.freeze(binding) as Styles<N>;
}

function entry(decl: EntryDecl, index: number, theme: Theme): AnyStyle {
  const { rest, states } = split(decl, index, theme);
  const coats = Object.entries(states).map(([name, coat]) => [name, stabilise(coat)] as const);
  return stabilise(rest, coats.length > 0 ? Object.fromEntries(coats) : undefined);
}

export function resolveStyles<N extends string>(
  definition: Styles<N>,
  scope: StyleScope,
): Styles<N> {
  return (definition as StyleBinding<N>)[RESOLVE]?.(scope) ?? definition;
}

/** Bind a declaration to this root and subscribe only to relevant breakpoint steps.
 *  A set already bound comes back as it is. */
export function useStyles<N extends string>(definition: Styles<N>): Styles<N> {
  const binding = definition as StyleBinding<N>;
  const scope = useStyleScope();
  const at = binding[MASK] ? use(BreakpointIndexContext) : -1;
  return binding[RESOLVE]?.(scope, undefined, at < 0 ? undefined : at) ?? definition;
}

/** One style, for the handful of places a set of one would be noise. Resolved
 *  against the theme active at the first read. A caller that must follow a
 *  swap uses `styles()` and reads at render time. */
export function style(decl: EntryDecl): AnyStyle {
  return styles({ only: decl }).only;
}

const shared = scopedCache<AnyStyle & Record<string, unknown>>();

const rebuilt = themedCache<AnyStyle>(4096);

/**
 * A style a third party rebuilt as a plain object, registered again by its
 * content: a router's link spreads the style the kit hands it into its own
 * active-state style, and the fresh object it makes is registered by nothing,
 * so the browser paints every property of it inline. Keyed on the content,
 * every link carrying the same paint shares one entry and one set of classes.
 */
export function registered(given: StyleProp<AnyStyle>): AnyStyle {
  const flat = StyleSheet.flatten(given) ?? {};
  return rebuilt(JSON.stringify(flat), () => stabilise(flat));
}

/**
 * A style shared by identity with every caller passing the same `key`, for the
 * values a render computes rather than declares.
 *
 * Registered like `styles`, and shared by identity on top of that: styleq keys
 * its compiled-style cache on the leaf object, so resolving one per render is a
 * guaranteed miss even once the declaration compiles to a class.
 *
 * The key identifies the DECLARATION, so one stating a value per breakpoint
 * carries the step it was resolved at (see <Text>); the breakpoint is not part
 * of the key by itself, which is what keeps a flat declaration at one entry.
 */
export function sharedStyle(
  key: string,
  decl: StyleDecl,
  scope: StyleScope = DEFAULT_STYLE_SCOPE,
): AnyStyle & Record<string, unknown> {
  return shared(scope, key, () =>
    stabilise(normalize(decl, breakpointIndex(scope.breakpoints), activeTheme(scope.theme))),
  );
}
