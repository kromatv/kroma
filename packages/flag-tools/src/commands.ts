import type { Context } from './context.ts';
import { type Flags, readFlags, writeFlags } from './list.ts';
import { problems } from './problems.ts';
import { writeRust } from './rust.ts';
import { findUses, type Use } from './uses.ts';
import { removeWords, wordsOf } from './words.ts';

function known(flags: Flags, key = 'nothing'): string {
  if (!flags[key]) {
    throw new Error(`${key} is no flag. There are ${Object.keys(flags).join(', ')}`);
  }
  return key;
}

const spelled = ({ file, line }: Use): string => `  ${file}:${line}`;

const counted = (count: number): string => (count === 1 ? '1 use' : `${count} uses`);

function aligned(rows: readonly string[][]): string[] {
  const column = (at: number) => rows.flatMap((row) => row.slice(at, at + 1));
  const width = (at: number) => Math.max(...column(at).map(({ length }) => length));
  return rows.map((row) =>
    row
      .map((cell, at) => cell.padEnd(width(at)))
      .join('   ')
      .trimEnd(),
  );
}

/** Every flag, what it is, and what is wrong with any. */
export function listCommand({ root, set, print }: Context): void {
  const flags = readFlags(root);
  const uses = findUses(root, Object.keys(flags));
  const rows = Object.entries(flags).map(([key, stage]) => {
    const asked = uses.filter((use) => use.key === key && !use.isTest);
    return [key, stage, wordsOf(set, key).name, counted(asked.length)];
  });
  for (const line of aligned(rows)) {
    print(line);
  }
  for (const problem of problems({ root, set }, flags, uses)) {
    print(`\n! ${problem}`);
  }
}

/** Every line that asks for one flag. */
export function whereCommand({ root, print }: Context, [given]: string[]): void {
  const key = known(readFlags(root), given);
  const uses = findUses(root, [key]);
  print(`${key}: ${counted(uses.length)}`);
  for (const use of uses) {
    print(spelled(use));
  }
}

/** A beta is over: everyone has it, except where an owner chose. */
export function releaseCommand({ root, print }: Context, [given]: string[]): void {
  const flags = readFlags(root);
  const key = known(flags, given);
  writeFlags(root, { ...flags, [key]: 'released' });
  writeRust(root, readFlags(root));
  print(`${key} is released: on for everyone, except on a server whose owner chose otherwise.`);
}

/** The feature stays and its flag goes: what is left names it no more. */
export function removeCommand({ root, set, print }: Context, [given]: string[]): void {
  const flags = readFlags(root);
  const key = known(flags, given);
  const { [key]: _gone, ...rest } = flags;
  const uses = findUses(root, [key]);
  writeFlags(root, rest);
  writeRust(root, rest);
  removeWords(set, key);
  print(uses.length === 0 ? `${key} is gone.` : `${key} is gone. Still to take out of the code:`);
  for (const use of uses) {
    print(spelled(use));
  }
}

/** Writes the server's enum again, after a merge or a change by hand. */
export function syncCommand({ root, print }: Context): void {
  writeFlags(root, readFlags(root));
  writeRust(root, readFlags(root));
  print('The server lists the same flags as the apps again.');
}
