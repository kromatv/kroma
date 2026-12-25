import { breakpointIndex } from '#ui/core/breakpoint';
import { isOwnState } from '#ui/core/conditions';
import { type Split, split } from '#ui/core/normalize';
import { maskOf } from '#ui/core/states';
import type { StyleScope } from '#ui/core/style-scope';
import { activeTheme } from '#ui/core/theme';
import type {
  SlotShapes,
  SvConfig,
  SvFlatConfig,
  VariantGroups,
  VariantPicks,
} from '#ui/core/types';

export type RecipeConfig = SvConfig<SlotShapes, VariantGroups> | SvFlatConfig<VariantGroups>;

export type Picks = VariantPicks<VariantGroups>;

/** One layer of the cascade: what it paints on each slot, in slot order. */
export type SlotLayer = readonly (Split | undefined)[];

export interface CompiledLayers {
  slots: readonly string[];
  base: SlotLayer;
  groups: readonly string[];
  options: Record<string, Record<string, SlotLayer>>;
  rules: { when: [string, PropertyKey | undefined][]; layer: SlotLayer }[];
  mask: number;
  breakpoints: number;
}

export function slotNames(config: RecipeConfig): readonly string[] {
  return 'base' in config ? ['root'] : Object.keys(config.slots);
}

export function variantsOf(config: RecipeConfig): Record<string, Record<string, object>> {
  return config.variants ?? {};
}

function styleObject(declaration: unknown, slot: string): object | undefined {
  if (declaration !== undefined && (typeof declaration !== 'object' || declaration === null)) {
    throw new Error(`sv: slot "${slot}" must be a style object.`);
  }
  return declaration;
}

type LayerReader = (layer: object) => SlotLayer;

function layerReader(config: RecipeConfig, scope: StyleScope): LayerReader {
  const at = breakpointIndex(scope.breakpoints);
  const theme = activeTheme(scope.theme);
  if ('base' in config) {
    return (layer) => [split(styleObject(layer, 'root'), at, theme)];
  }
  const names = slotNames(config);
  return (layer) =>
    names.map((name) => split(styleObject(Reflect.get(layer, name), name), at, theme));
}

function declaredBy(layers: readonly SlotLayer[]): Pick<CompiledLayers, 'mask' | 'breakpoints'> {
  let mask = 0;
  let breakpoints = 0;
  for (const piece of layers.flat()) {
    if (piece) {
      mask |= maskOf(piece.declared.filter(isOwnState));
      breakpoints |= piece.breakpoints;
    }
  }
  return { mask, breakpoints };
}

/** Resolves every layer of a recipe against the scope's theme and breakpoint. */
export function compileLayers(config: RecipeConfig, scope: StyleScope): CompiledLayers {
  const read = layerReader(config, scope);
  const base = read('base' in config ? config.base : config.slots);
  const options: CompiledLayers['options'] = {};
  for (const [group, choices] of Object.entries(variantsOf(config))) {
    options[group] = Object.fromEntries(
      Object.entries(choices).map(([option, layer]) => [option, read(layer)]),
    );
  }
  const rules = (config.compound ?? []).map((rule) => ({
    when: Object.entries(rule.when),
    layer: read(rule.style),
  }));
  const every = [
    base,
    ...Object.values(options).flatMap((choices) => Object.values(choices)),
    ...rules.map((rule) => rule.layer),
  ];
  return {
    slots: slotNames(config),
    base,
    groups: Object.keys(options),
    options,
    rules,
    ...declaredBy(every),
  };
}
