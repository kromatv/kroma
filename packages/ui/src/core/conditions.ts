// The signs a style states its conditions with, the ones CSS taught everyone:
// `:` a state of the control, `group:` a state of the control around, `@` a
// screen size. A key with no sign is a style.

import { SV_STATES, type SvStateName } from '#ui/core/states';
import { BREAKPOINTS } from '#ui/core/tokens/layout';

export type GroupState = `group:${Exclude<SvStateName, 'disabled'>}`;

/** A state a style changes in: the control's own, or the one of the control
 *  around. */
export type CoatName = SvStateName | GroupState;

export const GROUP_STATES: readonly GroupState[] = ['group:hover', 'group:focus', 'group:press'];

/** In cascade order: what a style says of its own control covers what it says
 *  of the control around. */
export const COAT_NAMES: readonly CoatName[] = [...GROUP_STATES, ...SV_STATES];

export const isOwnState = (name: CoatName): name is SvStateName => !name.startsWith('group:');

/** A screen size, as a position in `BREAKPOINTS`, or a state. */
export type Condition = { readonly step: number } | { readonly state: CoatName };

const STEP_SIGNS = BREAKPOINTS.slice(1).map((name) => `@${name}`);

const STATE_SIGNS = SV_STATES.map((name) => `:${name}`);

const CONDITIONS: ReadonlyMap<string, Condition> = new Map<string, Condition>([
  ...STEP_SIGNS.map((sign, at) => [sign, { step: at + 1 }] as const),
  ...SV_STATES.flatMap((state) => [
    [`:${state}`, { state }] as const,
    [`_${state}`, { state }] as const,
  ]),
  ...GROUP_STATES.map((state) => [state, { state }] as const),
]);

const SIGNS = '@:_';

const quoted = (signs: readonly string[]) => signs.map((sign) => `'${sign}'`).join(', ');

/** The condition a key of a style states, or null for a key that is a style.
 *  A sign followed by no known name throws: React Native would drop it in
 *  silence. */
export function conditionOf(key: string): Condition | null {
  const known = CONDITIONS.get(key);
  if (known) {
    return known;
  }
  if (!SIGNS.includes(key.charAt(0)) && !key.startsWith('group:')) {
    return null;
  }
  throw new Error(
    `'${key}' is not a condition a style knows. A state is ${quoted(STATE_SIGNS)}; the state of the control around is ${quoted(GROUP_STATES)}; a screen size is ${quoted(STEP_SIGNS)}. Anything else a component can be in is a variant of its recipe.`,
  );
}
