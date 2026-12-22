import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CatalogPath } from '../src/layout.ts';
import { catalogPath } from './folder.ts';

const ANNOUNCE = fileURLToPath(new URL('../src/announce.ts', import.meta.url));
const UNQUOTABLE = /["'`\\\r\n\u2028\u2029]/;

/** The event the dev server sends when a catalog file is saved, carrying the
 *  file as it now reads. */
export const SAVED_EVENT = 'kroma:catalog';

/** A path as a specifier in generated source. Forward slashes, so Windows
 *  reads like everywhere else, and nothing that could close the quote: a
 *  directory named with one is refused rather than written into a module. */
export function specifier(path: string): string {
  const forward = path.split(sep).join('/');
  if (UNQUOTABLE.test(forward)) {
    throw new Error(`catalog path cannot be imported: ${path}`);
  }
  return `"${forward}"`;
}

interface LocaleFile {
  locale: string;
  path: string;
}

interface Announced {
  imports: string[];
  entries: string[];
}

function fetched(own: readonly LocaleFile[]): Announced {
  return {
    imports: [],
    entries: own.map(
      ({ locale, path }) => `${locale}: () => import(${path}).then((m) => m.default)`,
    ),
  };
}

function bundled(own: readonly LocaleFile[]): Announced {
  return {
    imports: own.map(({ path }, at) => `import catalog${at} from ${path};`),
    entries: own.map(({ locale }, at) => `${locale}: catalog${at}`),
  };
}

// Under the dev server a saved catalog is handed to the engine as it now
// reads, so the page shows the new text without a reload. `import.meta.hot` is
// undefined in a build, which drops the block.
function savedListener(file: string): string[] {
  const name = JSON.stringify(file);
  return [
    'if (import.meta.hot) {',
    `  import.meta.hot.on(${JSON.stringify(SAVED_EVENT)}, (saved) => {`,
    `    if (saved.file === ${name}) announceCatalogs(${name}, { [saved.locale]: saved.catalog });`,
    '  });',
    '}',
  ];
}

export interface CatalogModule {
  root: string;
  file: string;
  files: readonly CatalogPath[];
  eager: boolean;
  complete: readonly string[];
}

/** The module that hands a catalog file to the engine: a loader per locale,
 *  so only the rendered locale is fetched, or the catalogs themselves when
 *  eager. `complete` goes with them, so a locale missing a message of the file
 *  is fetched together with what it falls back to. */
export function renderCatalogModule(module: CatalogModule): string {
  const { root, file, files, eager, complete } = module;
  const own = files
    .filter((candidate) => candidate.file === file)
    .map((candidate) => ({
      locale: JSON.stringify(candidate.locale),
      path: specifier(catalogPath(root, candidate)),
    }));
  const { imports, entries } = eager ? bundled(own) : fetched(own);
  const lines = [
    `import { announceCatalogs } from ${specifier(ANNOUNCE)};`,
    ...imports,
    `announceCatalogs(${JSON.stringify(file)}, { ${entries.join(', ')} }, ${JSON.stringify(complete)});`,
    ...(eager ? [] : savedListener(file)),
  ];
  return `${lines.join('\n')}\n`;
}
