import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { CatalogIndex } from './catalog-index.ts';
import { sendSaved, watchCatalogs } from './catalog-watch.ts';
import { catalogsNamedIn, keysNamedIn } from './scan.ts';
import { UsageLedger } from './usage-ledger.ts';
import { catalogImport, loadVirtual, resolveVirtual } from './virtual-modules.ts';

export interface CatalogsOptions {
  /** The catalog directory: one folder per locale, one file per namespace, and
   *  the `i18n.json` that names the source language. */
  dir: string;
  /** Bundle every locale's catalog with the code instead of fetching the
   *  rendered locale's on demand. For a test runner, where nothing should
   *  suspend; a shell leaves it off. */
  eager?: boolean;
  /** Where a build writes which messages each chunk names, as JSON: the way to
   *  see why a chunk fetches a catalog file, and how much of it it reads. */
  report?: string;
  /** The most messages the client build may fetch before its first screen. A
   *  build past it fails, naming each file and the imports that led to it. */
  boot?: number;
  /** Called under the dev server after a catalog file is saved, added or
   *  removed, once the types are current: where a project keeps whatever else
   *  it derives from the catalogs in step. */
  onSave?: () => void;
}

type CacheKey = (module: { id: string; sourceCode: string }) => string | undefined;

/** The plugin, with the hook Vitest calls to key its module cache. */
export interface CatalogsPlugin extends Plugin {
  configureVitest(context: { defineCacheKeyGenerator: (key: CacheKey) => void }): void;
}

const cacheKey =
  (index: CatalogIndex): CacheKey =>
  ({ id, sourceCode }) =>
    index.isReader(id)
      ? `kroma:catalogs:${catalogsNamedIn(sourceCode, index.keys).join()}`
      : undefined;

function announcing(index: CatalogIndex, ledger: UsageLedger) {
  return (code: string, id: string) => {
    if (!index.isReader(id)) {
      return undefined;
    }
    const named = keysNamedIn(code, index.keys);
    if (named.size === 0) {
      return undefined;
    }
    ledger.note(id, named);
    const imports = [...named.keys()].sort((a, b) => a.localeCompare(b)).map(catalogImport);
    // Appended, never inserted: no line the upstream map knows about moves, so
    // that map still describes the result and nothing has to be regenerated.
    return { code: `${code}\n${imports.join('\n')}\n`, map: null };
  };
}

/**
 * Catalogs discovered from a folder, wired two ways.
 *
 * Types: `<dir>/messages.d.ts` is rewritten when the config resolves and, under
 * the dev server, whenever a catalog file appears or disappears or a file of
 * the source language is saved. It augments the registry, so a message is
 * known to the type checker, with its variables, the moment it is written.
 *
 * Code: every source module whose string literals name a key gets an import of
 * the catalog file holding it appended, so the file travels in the chunk graph
 * of the code that reads it. The imported module hands the engine one loader
 * per locale; the engine fetches the rendered locale's the moment the chunk
 * evaluates, and `useT` waits for it. Nothing is fetched for a language nobody
 * is reading, and nothing at runtime for a key the source names. A locale that
 * has not translated the whole file is fetched with its fallback. Vitest's
 * module cache is keyed on the catalog files each module gets, so a key moved
 * to another file reaches a module whose own source did not change.
 */
export function catalogs({
  dir,
  eager = false,
  onSave = () => undefined,
  ...limits
}: CatalogsOptions): CatalogsPlugin {
  const index = new CatalogIndex(resolve(dir));
  const ledger = new UsageLedger(limits);
  return {
    name: 'kroma:catalogs',
    // After the router's code splitter: a route file is cut into an eagerly
    // imported reference and a lazy component, and the literals live in the
    // component. Appending before the cut would put every route's catalogs in
    // the entry.
    enforce: 'post',
    configResolved: () => index.rescan(),
    configureVitest: ({ defineCacheKeyGenerator }) => defineCacheKeyGenerator(cacheKey(index)),
    configureServer: (server) => watchCatalogs(server, { index, onSave }),
    handleHotUpdate: ({ file, server }) => sendSaved(file, server, index),
    generateBundle(_options, bundle) {
      const over = ledger.close(this, bundle, index.keys);
      if (over) {
        this.error(over);
      }
    },
    resolveId: resolveVirtual,
    load: (id) => loadVirtual(id, { index, eager }),
    transform: announcing(index, ledger),
  };
}
