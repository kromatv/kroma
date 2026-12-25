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
  const [, path] = facadeModuleId?.split(CATALOGS) ?? [];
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

/** The files of a built client that the page declared in the module `page`
 *  loads: the code the router fetches for it, with all that code imports, and
 *  the messages of both that code and the client itself. */
export function pageFiles(
  bundle: Rolldown.OutputBundle,
  page: string,
  { base, boot }: PageFilesOptions,
): PageFiles {
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  const named = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const chunksOf = (names: Iterable<string>) => [...names].flatMap((name) => named.get(name) ?? []);
  const fetched = chunks.filter(({ facadeModuleId }) => facadeModuleId?.startsWith(`${page}?`));
  const loaded = runOrder([...boot, ...fetched.map(({ fileName }) => fileName)], (name) =>
    chunksOf([name]).flatMap(({ imports }) => imports),
  );
  const later = new Set(chunksOf(loaded).flatMap(({ dynamicImports }) => dynamicImports));
  return {
    scripts: loaded.filter((name) => !boot.includes(name)).map((name) => base + name),
    words: wordsOf(chunksOf(later), base),
  };
}
