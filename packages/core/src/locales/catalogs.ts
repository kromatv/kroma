import {
  type Catalog,
  type DeferredCatalogs,
  LABEL_NAMESPACE,
  parseCatalogPath,
} from '@kromatv/i18n';

// The Metro half; `catalogs.web.ts` beside it is Vite's. A native bundle is one
// file, so every language is in it, but a reader uses one or two: the language
// names are read at boot, since the locale set needs them before anything
// renders, and the rest of a language a namespace at a time, when it is first
// rendered.
// `require.context` is Metro's glob, expanded at build time from the literal
// call below, and a module it names is evaluated when it is asked for.
interface MetroContext {
  keys(): string[];
  (key: string): Catalog;
}

declare const require: {
  context(directory: string, recursive: boolean, filter: RegExp): MetroContext;
};

interface Bundled {
  catalogs: Record<string, Catalog>;
  deferred: DeferredCatalogs;
}

function mapValues<A, B>(from: Record<string, A>, change: (value: A) => B): Record<string, B> {
  return Object.fromEntries(Object.entries(from).map(([key, value]) => [key, change(value)]));
}

function bundled(): Bundled {
  let context: MetroContext;
  try {
    context = require.context('.', true, /\.json$/);
  } catch {
    return { catalogs: {}, deferred: {} };
  }
  const shipped: Record<string, Catalog> = {};
  const files: Record<string, Record<string, string[]>> = {};
  for (const key of context.keys()) {
    const at = parseCatalogPath(key);
    if (!at) {
      continue;
    }
    if (at.file === LABEL_NAMESPACE) {
      shipped[at.locale] = context(key);
      continue;
    }
    const namespaces = files[at.locale] ?? {};
    const keys = namespaces[at.namespace] ?? [];
    keys.push(key);
    namespaces[at.namespace] = keys;
    files[at.locale] = namespaces;
  }
  const read = (keys: string[]) => () => Object.assign({}, ...keys.map((key) => context(key)));
  const deferred = mapValues(files, (namespaces) => mapValues(namespaces, read));
  return { catalogs: shipped, deferred };
}

export const { catalogs, deferred } = bundled();

export const names: Readonly<Record<string, string>> | undefined = undefined;

export const lazy: Readonly<Record<string, Record<string, () => Promise<Catalog>>>> = {};
