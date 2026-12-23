import { type CatalogSet, localesOf } from './set.ts';
import type { BaseFile } from './version-bump.ts';

/** Where a command writes what it has to say. */
export type Print = (text: string) => void;

/** What a command runs over, and how it speaks. */
export interface Context {
  readonly sets: readonly CatalogSet[];
  /** The checkout the sets belong to, where source files are looked for. */
  readonly root: string;
  /** How the caller is spelled in a hint: `bun run i18n`, `kroma i18n`. */
  readonly bin: string;
  readonly print: Print;
  /** Where a module's version on the base branch is read, to bump it once
   *  per branch: git when left out. */
  readonly atBase?: BaseFile;
}

/** The set whose policy the others follow: the first one. */
export function primary(sets: readonly CatalogSet[]): CatalogSet {
  const [first] = sets;
  if (!first) {
    throw new Error('no catalogs in this workspace');
  }
  return first;
}

/** `locale` where a set of the workspace has it, and a refusal otherwise. */
export function known({ sets, bin }: Context, locale: string | undefined): string {
  if (locale === undefined) {
    throw new Error('name a locale, like de or pt-BR');
  }
  if (!sets.some((set) => localesOf(set).includes(locale))) {
    throw new Error(`no language "${locale}" here: start it with \`${bin} add ${locale}\``);
  }
  return locale;
}
