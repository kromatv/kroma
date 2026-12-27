import { dirname, join } from 'node:path';
import { compile } from '../glob';
import { grouped } from './grouped';
import type { Package } from './packages';

/** The files a specifier written in `from` may name, none when it names nothing of ours. */
export type Resolve = (from: string, specifier: string) => string[];

const EXTENSION = /\.(?:[cm]?[jt]sx?|json|css|mdx)$/;
const PLATFORM = /\.(?:web|native|ios|android|tv)$/;
const INDEX = /\/index$/;

/** Aliases the bundlers define for every package, where the others belong to one. */
const SHARED_ALIASES: Package['imports'] = {
  '#tv/*': ['packages/tv/src/*'],
  '#web/*': ['clients/web/src/*'],
};

/** Every way an import may spell `file`: as it is, without its extension, its platform or its `index`. */
function spellingsOf(file: string): string[] {
  const named = file.replace(EXTENSION, '');
  const shared = named.replace(PLATFORM, '');
  return [...new Set([file, named, shared, shared.replace(INDEX, '')])];
}

/** What `*` stands for in `name`, nothing when the pattern does not fit it. */
function starOf(pattern: string, name: string): string | undefined {
  const [before = '', after] = pattern.split('*');
  if (after === undefined) {
    return pattern === name ? '' : undefined;
  }
  const star = name.slice(before.length, name.length - after.length);
  return name === `${before}${star}${after}` ? star : undefined;
}

function targetsOf(table: Package['exports'], name: string): string[] {
  return Object.entries(table).flatMap(([pattern, targets]) => {
    const star = starOf(pattern, name);
    return star === undefined ? [] : targets.map((target) => target.replaceAll('*', star));
  });
}

type Find = (written: string) => string[];

/** The files a path without its ending, or with wildcards, may be. */
function finder(files: readonly string[]): Find {
  const spelled = grouped(
    files.flatMap((file) => spellingsOf(file).map((spelling) => [spelling, file] as const)),
  );
  const spelling = (name: string) => {
    const found = spelled.get(name);
    return found ? [...found] : [];
  };

  return (written) => {
    if (written.includes('*')) {
      const wanted = compile(written);
      return files.filter((file) => wanted.test(file));
    }
    const names = [written, written.replace(EXTENSION, '')];
    return [...new Set(names.flatMap(spelling))];
  };
}

/** `#ui/button` as its own package spells it, or as any package does when its own has no such alias. */
function aliased(packages: readonly Package[], from: string, specifier: string): string[] {
  const inside = ({ dir, imports }: Package) =>
    targetsOf(imports, specifier).map((target) => join(dir, target));
  const own = packages.filter(({ dir }) => from.startsWith(`${dir}/`)).flatMap(inside);
  return [
    ...(own.length > 0 ? own : packages.flatMap(inside)),
    ...targetsOf(SHARED_ALIASES, specifier),
  ];
}

function exported(packages: ReadonlyMap<string, Package>, specifier: string): string[] {
  const [scope, name, ...rest] = specifier.split('/');
  const own = packages.get(`${scope}/${name}`);
  return own
    ? targetsOf(own.exports, ['.', ...rest].join('/')).map((target) => join(own.dir, target))
    : [];
}

/** Resolves as every bundler here does at once: each platform's half of a split
 *  file is an answer, and so is every condition of a package's `exports`. */
export function resolver(files: readonly string[], packages: readonly Package[]): Resolve {
  const find = finder(files);
  const byName = new Map(packages.map((own) => [own.name, own]));
  const written = (from: string, name: string) => {
    if (name.startsWith('.')) {
      return [join(dirname(from), name)];
    }
    return name.startsWith('#') ? aliased(packages, from, name) : exported(byName, name);
  };

  return (from, specifier) => {
    const [name = ''] = specifier.split('?');
    return written(from, name).flatMap(find);
  };
}
