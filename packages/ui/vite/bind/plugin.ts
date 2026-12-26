import { MagicString } from 'magic-string';
import { ModuleLoader, parseModule, scopeOf } from '../atomic/module-scope.ts';
import { fileOf } from '../file-of.ts';
import { boundReads, writeBindings } from './bind.ts';

const PREFILTER = /[sS]tyle|\bsv(?:For)?\b/;

const SOURCE = /\.tsx?$/;

export interface BoundModule {
  readonly code: string;
  readonly map: ReturnType<MagicString['generateMap']>;
}

const NONE: ReadonlySet<string> = new Set();

/** `code` with the hook written into every component that reads a style the
 *  module declares or imports, or null when none does. */
export function bindModule(code: string, file: string, loader: ModuleLoader): BoundModule | null {
  if (!SOURCE.test(file) || !PREFILTER.test(code)) {
    return null;
  }
  const { body } = parseModule(code, file);
  const reads = boundReads({ body, scope: scopeOf({ body }, file), loader, fixed: NONE });
  if (reads.length === 0) {
    return null;
  }
  const s = new MagicString(code);
  s.prepend(writeBindings(s, reads, file));
  return {
    code: s.toString(),
    map: s.generateMap({ hires: true, source: file, includeContent: false }),
  };
}

/** `bindModule` over the workspace at `repoRoot`, which leaves a package's own
 *  files alone. */
export function styleBinder(repoRoot: string): (code: string, id: string) => BoundModule | null {
  const loader = new ModuleLoader({ repoRoot });
  return (code, id) => {
    const file = fileOf(id);
    return file.includes('/node_modules/') ? null : bindModule(code, file, loader);
  };
}

interface CacheKeyContext {
  id: string;
  sourceCode: string;
}

interface VitestContext {
  defineCacheKeyGenerator: (key: (module: CacheKeyContext) => string) => void;
}

/**
 * Binds the styles a component reads to its styling root, for a bundler that
 * compiles no style ahead of time: a test runner, the published kit, a module.
 * Vitest's module cache is keyed on what each module becomes, since a set it
 * imports is read from the file that declares it.
 */
export function kromaBoundStyles({ repoRoot }: { repoRoot: string }) {
  const bind = styleBinder(repoRoot);
  return {
    name: 'kroma-bound-styles',
    enforce: 'pre' as const,
    configureVitest: ({ defineCacheKeyGenerator }: VitestContext) => {
      defineCacheKeyGenerator(
        ({ id, sourceCode }) => `kroma-bound-styles:${bind(sourceCode, id)?.code ?? ''}`,
      );
    },
    transform: { order: 'pre' as const, handler: bind },
  };
}
