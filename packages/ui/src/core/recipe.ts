// `sv`, the recipe compiler: a props-to-style lookup for React Native, which has
// no className for cva/tailwind-variants to drive. Panda's `cva` shape, with
// interaction states nested under a `_` prefix inside the style they change.
//
// See packages/ui/README.md for the authoring guide.

import { breakpointIndex, breakpointStep } from '#ui/core/breakpoint';
import { compileRecipe, type Recipe } from '#ui/core/recipe-compile';
import type { RecipeConfig } from '#ui/core/recipe-layers';
import { declaredBreakpoints } from '#ui/core/shorthand-resolve';
import { useStyleScope } from '#ui/core/style-context';
import { DEFAULT_STYLE_SCOPE, type StyleScope } from '#ui/core/style-scope';
import { themeVersion } from '#ui/core/theme';
import type {
  AnySv,
  FlatVariantGroups,
  SlotShapes,
  StyleDecl,
  StyleSlots,
  SvConfig,
  SvFlatConfig,
  SvFn,
  VariantGroups,
} from '#ui/core/types';
import { useBreakpointStep } from '#ui/core/use-breakpoint.hook';

/** Single slot: `base` plus flat variant options, which is most components. */
export function sv<const V extends FlatVariantGroups = Record<string, never>>(
  config: SvFlatConfig<V>,
): SvFn<{ root: StyleDecl }, V>;

/** Named slots, all painted. Only the names are inferred, never the shapes: a
 *  variant option paints keys the base never mentioned. */
export function sv<
  S extends Record<string, StyleDecl>,
  const V extends VariantGroups<StyleSlots<S>> = Record<string, never>,
>(config: SvConfig<StyleSlots<S>, V> & { slots: S }): SvFn<StyleSlots<S>, V>;

export function sv(config: RecipeConfig): unknown {
  return defineRecipe(config);
}

/**
 * Names the slot shapes up front, for a recipe with a slot that feeds a
 * component's props rather than its style:
 *
 *   svFor<{ root: StyleDecl; icon: IconProps }>()({ slots: { … }, variants: { … } })
 *
 * Curried because TypeScript has no partial type-argument inference: naming the
 * shapes inline would forfeit inference of the variant groups, and every option
 * name would widen to `string`.
 */
export function svFor<P extends SlotShapes>() {
  return <const V extends VariantGroups<P> = Record<string, never>>(
    config: SvConfig<P, V>,
  ): SvFn<P, V> => sv(config as never) as SvFn<P, V>;
}

const BIND_RECIPE = Symbol('scoped-recipe');
const RECIPE_MASK = Symbol('recipe-breakpoints');

function recipeMask(value: unknown): number {
  if (!value || typeof value !== 'object') {
    return 0;
  }
  return Object.values(value).reduce<number>(
    (mask, child) => mask | recipeMask(child),
    declaredBreakpoints(value),
  );
}

type ScopedRecipe = AnySv & {
  [RECIPE_MASK]?: number;
  [BIND_RECIPE]?: (scope: StyleScope) => unknown;
};

function defineRecipe(config: RecipeConfig): Recipe {
  const definition = compileRecipe(config, DEFAULT_STYLE_SCOPE);
  const mask = recipeMask(config);
  const roots = new WeakMap<StyleScope, { version: number; index: number; recipe: Recipe }>();
  const bind = (scope: StyleScope): Recipe => {
    const version = themeVersion(scope.theme);
    const index = breakpointStep(mask, breakpointIndex(scope.breakpoints));
    const hit = roots.get(scope);
    if (hit?.version === version && hit.index === index) {
      return hit.recipe;
    }
    const recipe = compileRecipe(config, scope);
    roots.set(scope, { version, index, recipe });
    return recipe;
  };
  Object.defineProperty(definition, RECIPE_MASK, { value: mask });
  Object.defineProperty(definition, BIND_RECIPE, { value: bind });
  return definition;
}

export function bindRecipe<R>(recipe: R, scope: StyleScope): R {
  return ((recipe as unknown as ScopedRecipe | undefined)?.[BIND_RECIPE]?.(scope) ?? recipe) as R;
}

export function useSv<R>(recipe: R): R {
  const scope = useStyleScope();
  useBreakpointStep((recipe as ScopedRecipe | undefined)?.[RECIPE_MASK] ?? 0);
  return bindRecipe(recipe, scope);
}
