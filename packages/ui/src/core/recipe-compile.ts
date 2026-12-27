import { breakpointIndex } from '#ui/core/breakpoint';
import { stepAt } from '#ui/core/breakpoint-cascade';
import { cascadeOf, mergeSlot, type PickOf } from '#ui/core/recipe-cascade';
import {
  type CompiledLayers,
  compileLayers,
  type Picks,
  type RecipeConfig,
  slotNames,
  variantsOf,
} from '#ui/core/recipe-layers';
import { type SvState, stateSuffix } from '#ui/core/states';
import type { StyleScope } from '#ui/core/style-scope';
import { themeVersion } from '#ui/core/theme';
import type { SlotShapes, SvFn, VariantGroups } from '#ui/core/types';

// The key is built from the raw pick, so an undeclared variant value still mints
// an entry. Past the cap the recipe stops caching and behaves as before.
const CACHE_LIMIT = 1024;

type Painted = Record<string, object>;

interface Compiled extends CompiledLayers {
  cache: Map<string, Painted>;
}

export type Recipe = SvFn<SlotShapes, VariantGroups>;

function stepOf({ breakpoints }: CompiledLayers, scope: StyleScope): number {
  return breakpoints === 0 ? 0 : stepAt(breakpoints, breakpointIndex(scope.breakpoints));
}

// The theme and the breakpoint are both compiled in, so either one moving
// rebuilds the layers and drops what was painted from them.
function upToDate(config: RecipeConfig, scope: StyleScope): () => Compiled {
  let compiled: Compiled | undefined;
  let version = -1;
  let step = 0;
  return () => {
    const at = themeVersion(scope.theme);
    if (compiled && version === at && stepOf(compiled, scope) === step) {
      return compiled;
    }
    compiled = { ...compileLayers(config, scope), cache: new Map() };
    version = at;
    step = stepOf(compiled, scope);
    return compiled;
  };
}

function cacheKey(compiled: Compiled, pickOf: PickOf, state: SvState | undefined): string {
  let key = '';
  for (const group of compiled.groups) {
    key += `${String(pickOf(group))}|`;
  }
  return key + stateSuffix(state, compiled.mask);
}

function paint(compiled: Compiled, pickOf: PickOf, state: SvState | undefined): Painted {
  const layers = cascadeOf(compiled, pickOf);
  const active = compiled.mask === 0 ? undefined : state;
  const painted: Painted = {};
  compiled.slots.forEach((name, slot) => {
    painted[name] = mergeSlot(layers, slot, active);
  });
  return Object.freeze(painted);
}

/** A recipe resolved against one scope, compiled on its first use and painted
 *  once per combination of picks and declared states. */
export function compileRecipe(config: RecipeConfig, scope: StyleScope): Recipe {
  const defaults: Picks = config.defaults ?? {};
  const current = upToDate(config, scope);

  const recipe = (picks?: Picks, state?: SvState): Painted => {
    const compiled = current();
    const pickOf: PickOf = (group) => picks?.[group] ?? defaults[group];
    const key = cacheKey(compiled, pickOf, state);
    const hit = compiled.cache.get(key);
    if (hit) {
      return hit;
    }
    const painted = paint(compiled, pickOf, state);
    if (compiled.cache.size < CACHE_LIMIT) {
      compiled.cache.set(key, painted);
    }
    return painted;
  };

  const options = Object.fromEntries(
    Object.entries(variantsOf(config)).map(([group, choices]) => [group, Object.keys(choices)]),
  );
  return Object.assign(recipe, { defaults, options, slots: slotNames(config) });
}
