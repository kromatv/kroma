// `sv`, the recipe compiler: a props-to-style lookup for React Native, which has
// no className for cva/tailwind-variants to drive. Panda's `cva` shape, with
// interaction states nested under a `_` prefix inside the style they change.
//
// See packages/ui/README.md for the authoring guide.

import { use } from 'react';
import { breakpointIndex } from '#ui/core/breakpoint';
import { stepAt } from '#ui/core/breakpoint-cascade';
import { compileRecipe, type Recipe } from '#ui/core/recipe-compile';
import { type RecipeConfig, variantsOf } from '#ui/core/recipe-layers';
import { declaredBreakpoints } from '#ui/core/shorthand-resolve';
import { BreakpointIndexContext, useStyleScope } from '#ui/core/style-context';
import { DEFAULT_STYLE_SCOPE, type StyleScope } from '#ui/core/style-scope';
import { themeVersion } from '#ui/core/theme';
import type {
  AnySv,
  RecipeInput,
  SlotShapes,
  SvConfig,
  SvFn,
  SvOf,
  VariantGroups,
} from '#ui/core/types';

/**
 * A component's design: what it starts from, what each variant changes, and what
 * each interaction state changes on top.
 *
 *   const button = sv({
 *     base: { px: 16, radius: 'md', bg: 'accent', ':hover': { bg: 'accentHover' } },
 *     variants: { size: { sm: { h: 32 }, lg: { h: 48 } } },
 *     defaults: { size: 'sm' },
 *   });
 *
 * `base` is for one slot, read back as `.root`; a component painting several
 * names them under `slots`, and every layer then says which slot it paints.
 */
export function sv<
  const N extends string = never,
  const V extends VariantGroups = Record<string, never>,
>(config: RecipeInput<N, V>): SvOf<N, V>;

export function sv(config: object): unknown {
  return defineRecipe(config as RecipeConfig);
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
export function svFor<P extends SlotShapes>(): <
  const V extends VariantGroups = Record<string, never>,
>(
  config: SvConfig<P, V>,
) => SvFn<P, V>;

export function svFor(): unknown {
  return defineRecipe;
}

const BIND_RECIPE = Symbol('scoped-recipe');
const RECIPE_MASK = Symbol('recipe-breakpoints');

function recipeMask(config: RecipeConfig): number {
  const flat = 'base' in config;
  const layers: object[] = [
    flat ? config.base : config.slots,
    ...Object.values(variantsOf(config)).flatMap((options) => Object.values(options)),
    ...(config.compound ?? []).map((rule) => rule.style),
  ];
  const declarations = flat ? layers : layers.flatMap((slots) => Object.values(slots));
  return declarations.reduce<number>((mask, decl) => mask | declaredBreakpoints(decl ?? {}), 0);
}

type ScopedRecipe = AnySv & {
  readonly [RECIPE_MASK]?: number;
  [BIND_RECIPE]?: (scope: StyleScope) => unknown;
};

function defineRecipe(config: RecipeConfig): Recipe {
  const definition = compileRecipe(config, DEFAULT_STYLE_SCOPE);
  let mask: number | undefined;
  const steps = () => {
    mask ??= recipeMask(config);
    return mask;
  };
  const roots = new WeakMap<StyleScope, { version: number; index: number; recipe: Recipe }>();
  const bind = (scope: StyleScope): Recipe => {
    const version = themeVersion(scope.theme);
    const index = stepAt(steps(), breakpointIndex(scope.breakpoints));
    const hit = roots.get(scope);
    if (hit?.version === version && hit.index === index) {
      return hit.recipe;
    }
    const recipe = compileRecipe(config, scope);
    roots.set(scope, { version, index, recipe });
    return recipe;
  };
  Object.defineProperty(definition, RECIPE_MASK, { get: steps });
  Object.defineProperty(definition, BIND_RECIPE, { value: bind });
  return definition;
}

const scoped = (recipe: unknown) => recipe as ScopedRecipe | undefined;

export function bindRecipe<R>(recipe: R, scope: StyleScope): R {
  return (scoped(recipe)?.[BIND_RECIPE]?.(scope) ?? recipe) as R;
}

/** A recipe bound to the styling root around the component: it follows the
 *  root's theme and the breakpoints the recipe names. */
export function useSv<R>(recipe: R): R {
  const scope = useStyleScope();
  if (scoped(recipe)?.[RECIPE_MASK]) {
    use(BreakpointIndexContext);
  }
  return bindRecipe(recipe, scope);
}
