import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const LIST = 'packages/client/src/api/flags/flags.json';

/** How far a feature has come: `released` is on for everyone, `beta` off
 *  for everyone, until an owner chooses. */
export type Stage = 'released' | 'beta';

/** The one list of flags, by key. */
const Flags = z.record(z.string().regex(/^[a-z][a-zA-Z0-9]*$/), z.enum(['released', 'beta']));
export type Flags = Readonly<Record<string, Stage>>;

export function readFlags(root: string): Flags {
  return Flags.parse(JSON.parse(readFileSync(join(root, LIST), 'utf8')));
}

/** Writes the list in the order of its keys, so two branches that each add a
 *  flag rarely meet on one line. */
export function writeFlags(root: string, flags: Flags): void {
  const sorted = Object.entries(flags).sort(([a], [b]) => a.localeCompare(b));
  const checked = Flags.parse(Object.fromEntries(sorted));
  writeFileSync(join(root, LIST), `${JSON.stringify(checked, null, 2)}\n`);
}
