import type { CatalogSet } from '@kromatv/i18n-tools';
import type { Flags } from './list.ts';
import { isRustCurrent } from './rust.ts';
import { findUses, type Use } from './uses.ts';
import { wordsOf } from './words.ts';

function problemsOf(set: CatalogSet, flag: string, uses: readonly Use[]): string[] {
  const { name, hint } = wordsOf(set, flag);
  const isUsed = uses.some((use) => use.key === flag && !use.isTest);
  return [
    ...(name && hint
      ? []
      : [`${flag} has no name or no sentence: write flags.${flag} and its Hint`]),
    ...(isUsed ? [] : [`${flag} does nothing: no code asks for it`]),
  ];
}

/** What is wrong with the flags of a checkout, one line for each. */
export function problems(
  { root, set }: Readonly<{ root: string; set: CatalogSet }>,
  flags: Flags,
  uses: readonly Use[] = findUses(root, Object.keys(flags)),
): string[] {
  const rust = isRustCurrent(root, flags)
    ? []
    : ['the server has another list: run `bun run flags sync`'];
  return [...rust, ...Object.keys(flags).flatMap((flag) => problemsOf(set, flag, uses))];
}
