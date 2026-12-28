import { matchesAny } from '../glob';
import type { Changed } from '../github/changed-files';
import { isPipeline } from '../lanes/lanes';
import {
  isCode,
  isTestFile,
  linksOf,
  literals,
  type Names,
  nodeOf,
  reachedFrom,
  valueImports,
} from './links';
import { packagesOf } from './packages';
import { type Resolve, resolver } from './resolve';
import type { Tree } from './tree';

const RUNNER = ['vitest.config.ts', 'vitest.setup.ts', 'vitest.global.ts'];

const INSTALL = ['bun.lock', 'package.json', 'patches/**', '.bun-version', 'tsconfig.base.json'];

const READ_BY_A_PLUGIN = ['packages/cli/examples/**'];

const IMPORTED_BY_A_PLUGIN = [
  'packages/i18n/src/announce.ts',
  'packages/ui/src/lib/parts/component-names.ts',
];

const EVERY = [...INSTALL, ...READ_BY_A_PLUGIN, ...IMPORTED_BY_A_PLUGIN];

const PLATFORM = /\.(?:web|native|ios|android|tv)\.tsx?$/;
const WORKSPACE = /^(?:apps|clients|modules|packages)\/[^/]+\//;
const UNREAD = ['**/*.{md,rs,sql,toml,wit}', '**/Cargo.lock'];

const TOUCHES_FILES =
  /['"](?:node:)?(?:fs|child_process)(?:\/promises)?['"]|\bBun\.(?:file|spawn|Glob)|from 'bun'/;
const KNOWS_ITS_PLACE = /import\.meta\.(?:dirname|url|dir|filename)|process\.cwd\(\)|__dirname/;

/** The runner's own files, every plugin they transform the tests with, and what they put in the
 *  place of a native module. */
function runnerFiles(tree: Tree, resolve: Resolve): Set<string> {
  const tracked = new Set(tree.files);
  const own = RUNNER.filter((file) => tracked.has(file));
  const reached = new Set(own);
  for (const file of reached) {
    const imported = tracked.has(file) ? valueImports(resolve)(file, tree.read(file)) : [];
    for (const target of imported.filter((name) => !PLATFORM.test(name))) {
      reached.add(target);
    }
  }
  const named = own.flatMap((file) => literals(resolve)(file, tree.read(file)));
  return new Set([...reached, ...named.filter(isCode)]);
}

/** Whoever runs code that touches files and code that knows where it is: what it reads is computed,
 *  so no literal names it. */
function readersOf(tree: Tree, imports: Names): Set<string> {
  const links = linksOf(tree, imports);
  const sources = tree.files.filter(isCode);
  const running = (pattern: RegExp) =>
    reachedFrom(
      sources.filter((file) => pattern.test(tree.read(file))),
      links,
    );
  const placed = running(KNOWS_ITS_PLACE);
  return new Set([...running(TOUCHES_FILES)].filter((file) => placed.has(file)));
}

/** Where a change enters the graph. A source is named by who loads it. Data often is not, like the
 *  messages a generator reads, so it counts as a change to its whole workspace. */
function entered(file: string, tree: Tree): string[] {
  const workspace = WORKSPACE.exec(file)?.[0];
  const isNamed = isCode(file) || nodeOf(file) !== file || matchesAny(file, UNREAD);
  return isNamed || workspace === undefined
    ? [nodeOf(file)]
    : [file, ...tree.files.filter((other) => other.startsWith(workspace))];
}

/** The tests a change can reach, or `'all'` when it changes how every one of them runs. A test that
 *  finds its files by itself is always one of them. */
export function affectedTests(changed: Changed, tree: Tree): Changed {
  if (changed === 'all') {
    return 'all';
  }
  const resolve = resolver([...new Set([...tree.files, ...changed])], packagesOf(tree));
  const runner = runnerFiles(tree, resolve);
  if (changed.some((file) => runner.has(file) || isPipeline(file) || matchesAny(file, EVERY))) {
    return 'all';
  }
  const starts = changed.flatMap((file) => entered(file, tree));
  const reached = reachedFrom(starts, linksOf(tree, literals(resolve)));
  const readers = readersOf(tree, valueImports(resolve));
  return tree.files.filter((file) => isTestFile(file) && (reached.has(file) || readers.has(file)));
}
