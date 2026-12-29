import { parseCatalogPath } from '@kromatv/i18n/layout';
import type { Rolldown } from 'vite';
import { runOrder } from './run-order.ts';

const CATALOGS = '/locales/';

/** What one page of a client loads that not every page does. */
export interface PageFiles {
  scripts: string[];
  /** The messages it is drawn with, by language. */
  words: Record<string, string[]>;
}

export interface PageFilesOptions {
  /** The address the files are served under. */
  base: string;
  /** The names of the chunks every page starts from. */
  boot: readonly string[];
}

function catalogOf({ facadeModuleId }: Rolldown.OutputChunk) {
  const path = facadeModuleId?.split(CATALOGS)[1];
  return path === undefined ? null : parseCatalogPath(path);
}

function wordsOf(chunks: readonly Rolldown.OutputChunk[], base: string): PageFiles['words'] {
  const words = new Map<string, string[]>();
  for (const chunk of chunks) {
    const catalog = catalogOf(chunk);
    if (catalog) {
      const files = words.get(catalog.locale) ?? [];
      words.set(catalog.locale, [...files, base + chunk.fileName]);
    }
  }
  return Object.fromEntries(words);
}

/** The files of a built client that a page loads, the modules of its `routes`
 *  given from the outermost: the code the router fetches for them, with all that code imports, and
 *  the messages of both that code and the client itself. */
export function pageFiles(
  bundle: Rolldown.OutputBundle,
  routes: readonly string[],
  { base, boot }: PageFilesOptions,
): PageFiles {
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  const importsOf = new Map(chunks.map(({ fileName, imports }) => [fileName, imports]));
  const chunksOf = (names: readonly string[]) =>
    chunks.filter(({ fileName }) => names.includes(fileName));
  const fetched = routes.flatMap((route) =>
    chunks.filter(({ facadeModuleId }) => facadeModuleId?.startsWith(`${route}?`)),
  );
  const loaded = runOrder([...boot, ...fetched.map(({ fileName }) => fileName)], (name) =>
    importsOf.get(name),
  );
  const later = chunksOf(loaded).flatMap(({ dynamicImports }) => dynamicImports);
  return {
    scripts: loaded.filter((name) => !boot.includes(name)).map((name) => base + name),
    words: wordsOf(chunksOf(later), base),
  };
}
