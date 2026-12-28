import declared from './flags.json';
import type { FlagValues } from './values';

const STAGES = declared;

/** A feature an owner can turn on and off. `bun run flags new` adds one. */
export type FlagKey = keyof typeof STAGES;

/** Whether `flag` is on in `values`, what the server said of the account. A
 * server that does not name it gives what the flag's stage does: a released
 * feature is on, one still being tried is off. */
export function isFlagOn(flag: FlagKey, values: FlagValues | undefined): boolean {
  return values?.[flag] ?? STAGES[flag] === 'released';
}
