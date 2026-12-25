import { mergeStatic } from '#ui/core/atomic/register';
import { isStaticStyle } from '#ui/core/atomic/static-style';
import type { CompiledLayers, SlotLayer } from '#ui/core/recipe-layers';
import { stabilise } from '#ui/core/stabilise';
import { SV_STATES, type SvState } from '#ui/core/states';

export type PickOf = (group: string) => PropertyKey | undefined;

/** The layers a pick wears, in cascade order: the base, each picked option,
 *  then every compound whose condition holds. */
export function cascadeOf(compiled: CompiledLayers, pickOf: PickOf): readonly SlotLayer[] {
  const layers = [compiled.base];
  for (const group of compiled.groups) {
    const pick = pickOf(group);
    const layer = pick === undefined ? undefined : compiled.options[group]?.[String(pick)];
    if (layer) {
      layers.push(layer);
    }
  }
  for (const rule of compiled.rules) {
    if (rule.when.every(([group, value]) => pickOf(group) === value)) {
      layers.push(rule.layer);
    }
  }
  return layers;
}

function pushCoats(
  parts: Record<string, unknown>[],
  coats: { layers: readonly SlotLayer[]; slot: number; state: SvState },
): void {
  for (const name of SV_STATES) {
    if (coats.state[name] !== true) {
      continue;
    }
    for (const layer of coats.layers) {
      const coat = layer[coats.slot]?.states[name];
      if (coat) {
        parts.push(coat);
      }
    }
  }
}

/** One slot painted: every layer's rest value, then each active state sweeping
 *  every layer again, so a variant's `':hover'` beats the base's. A slot the
 *  build compiled merges without registering new rules. */
export function mergeSlot(
  layers: readonly SlotLayer[],
  slot: number,
  state: SvState | undefined,
): Record<string, unknown> {
  const parts: Record<string, unknown>[] = [];
  for (const layer of layers) {
    const rest = layer[slot]?.rest;
    if (rest) {
      parts.push(rest);
    }
  }
  if (state) {
    pushCoats(parts, { layers, slot, state });
  }
  if (isStaticStyle(parts[0])) {
    return mergeStatic(parts);
  }
  const merged = {};
  Object.assign(merged, ...parts);
  return stabilise(merged);
}
