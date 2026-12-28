import type { Context } from './context.ts';
import { type Flags, readFlags, writeFlags } from './list.ts';
import { problems } from './problems.ts';
import { writeRust } from './rust.ts';
import { findUses, type Use } from './uses.ts';
import { removeWords, wordsOf } from './words.ts';

function known(flags: Flags, key: string | undefined): string {
  if (key === undefined || !flags[key]) {
    throw new Error(`${key ?? 'nothing'} is no flag. There are ${Object.keys(flags).join(', ')}`);
  }
  return key;
}

const spelled = ({ file, line }: Use): string => `  ${file}:${line}`;

const counted = (count: number): string => (count === 1 ? '1 use' : `${count} uses`);

function aligned(rows: readonly string[][]): string[] {
  const width = (at: number) => Math.max(...rows.map((row) => row[at]?.length ?? 0));
  return rows.map((row) =>
    row
      .map((cell, at) => cell.padEnd(width(at)))
      .join('   ')
      .trimEnd(),
  );
}

/** Every flag, what it is, and what is wrong with any. */
export function listCommand({ root, set, print }: Context): number {
  const flags = readFlags(root);
  const uses = findUses(root, Object.keys(flags));
  const rows = Object.entries(flags).map(([key, stage]) => {
    const asked = uses.get(key)?.filter((use) => !use.isTest) ?? [];
    return [key, stage, wordsOf(set, key).name, counted(asked.length)];
  });
  for (const line of aligned(rows)) {
    print(line);
  }
  for (const problem of problems({ root, set }, flags, uses)) {
    print(`\n! ${problem}`);
  }
  return 0;
}

/** Every line that asks for one flag. */
export function whereCommand({ root, print }: Context, [given]: string[]): number {
  const key = known(readFlags(root), given);
  const uses = findUses(root, [key]).get(key) ?? [];
  print(`${key}: ${counted(uses.length)}`);
  for (const use of uses) {
    print(spelled(use));
  }
  return 0;
}

/** A beta is over: everyone has it, except where an owner chose. */
export function releaseCommand({ root, print }: Context, [given]: string[]): number {
  const flags = readFlags(root);
  const key = known(flags, given);
  writeFlags(root, { ...flags, [key]: 'released' });
  writeRust(root, readFlags(root));
  print(`${key} is released: on for everyone, except on a server whose owner chose otherwise.`);
  return 0;
}

/** The feature stays and its flag goes: what is left names it no more. */
export function removeCommand({ root, set, print }: Context, [given]: string[]): number {
  const { [known(readFlags(root), given)]: _gone, ...rest } = readFlags(root);
  const key = given ?? '';
  const uses = findUses(root, [key]).get(key) ?? [];
  writeFlags(root, rest);
  writeRust(root, rest);
  removeWords(set, key);
  print(uses.length === 0 ? `${key} is gone.` : `${key} is gone. Still to take out of the code:`);
  for (const use of uses) {
    print(spelled(use));
  }
  return 0;
}

/** Writes the server's enum again, after a merge or a change by hand. */
export function syncCommand({ root, print }: Context): number {
  writeFlags(root, readFlags(root));
  writeRust(root, readFlags(root));
  print('The server lists the same flags as the apps again.');
  return 0;
}
