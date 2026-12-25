// An authored declaration, sorted by condition: the values that always hold,
// then what each screen size and each state changes about them.

import { COAT_NAMES, type CoatName, conditionOf } from '#ui/core/conditions';
import { SV_STATES } from '#ui/core/states';
import { BREAKPOINTS } from '#ui/core/tokens/layout';

type Values = Record<string, unknown>;

/** Values that hold from one breakpoint up, 0 for every width. */
export interface Layer {
  readonly from: number;
  readonly values: Values;
}

export interface Sorted {
  readonly rest: Layer[];
  readonly states: Partial<Record<CoatName, Layer[]>>;
}

const STATE_NAMES: ReadonlySet<string> = new Set(SV_STATES);

const STATED: ReadonlySet<string> = new Set([...BREAKPOINTS, ...SV_STATES]);

function isPerState(value: unknown): value is Values {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return keys.every((key) => STATED.has(key)) && SV_STATES.some((state) => state in value);
}

function blockOf(key: string, block: unknown): object {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) {
    throw new Error(`'${key}' takes a block of styles: '${key}': { opacity: 0.8 }.`);
  }
  return block;
}

function flatBlock(key: string, block: unknown): Values {
  const values = blockOf(key, block);
  for (const inner of Object.keys(values)) {
    const nested = conditionOf(inner);
    if (nested) {
      throw new Error(
        'step' in nested
          ? `'${inner}' goes around '${key}', not inside it: '${inner}': { '${key}': { … } }.`
          : `'${inner}' cannot go inside '${key}': a style changes in one state at a time.`,
      );
    }
  }
  return { ...values };
}

type StatedBlocks = Partial<Record<CoatName, Values>>;

interface Block {
  readonly values: Values;
  readonly states: StatedBlocks;
}

function sortValue(key: string, value: unknown, { values, states }: Block): void {
  if (!isPerState(value)) {
    values[key] = value;
    return;
  }
  const steps = Object.entries(value).filter(([name]) => !STATE_NAMES.has(name));
  if (steps.length > 0) {
    values[key] = Object.fromEntries(steps);
  }
  for (const name of SV_STATES) {
    if (name in value) {
      states[name] = { [key]: value[name], ...states[name] };
    }
  }
}

function push(sorted: Sorted, from: number, { values, states }: Block): void {
  sorted.rest.push({ from, values });
  for (const name of COAT_NAMES) {
    const stated = states[name];
    if (stated) {
      sorted.states[name] = [...(sorted.states[name] ?? []), { from, values: stated }];
    }
  }
}

function sortBlock(decl: object, from: number, sorted: Sorted): void {
  const block: Block = { values: {}, states: {} };
  for (const [key, value] of Object.entries(decl)) {
    const condition = conditionOf(key);
    if (!condition) {
      sortValue(key, value, block);
    } else if (value === undefined) {
      continue;
    } else if ('state' in condition) {
      const { state } = condition;
      block.states[state] = { ...block.states[state], ...flatBlock(key, value) };
    } else if (from > 0) {
      throw new Error(`'${key}' cannot go inside another screen size: write the two side by side.`);
    } else {
      sortBlock(blockOf(key, value), condition.step, sorted);
    }
  }
  push(sorted, from, block);
}

/** Sorts a declaration by condition, or throws on a condition no style knows. */
export function sortDeclaration(decl: object): Sorted {
  const sorted: Sorted = { rest: [], states: {} };
  sortBlock(decl, 0, sorted);
  return sorted;
}
