import { LABEL_NAMESPACE } from '../src/locales.ts';
import type { CatalogIndex } from './catalog-index.ts';
import { renderCatalogModule } from './catalog-module.ts';
import { completeLocales, localeNames } from './folder.ts';

const VIRTUAL = 'virtual:kroma-catalog/';
const RESOLVED = '\0kroma-catalog:';
const NAMES = 'virtual:kroma-locale-names';
const RESOLVED_NAMES = '\0kroma-locale-names';

/** The statement that puts a catalog file in the chunk of the module it is
 *  appended to. */
export function catalogImport(file: string): string {
  return `import ${JSON.stringify(VIRTUAL + file)};`;
}

export function resolveVirtual(id: string): string | undefined {
  if (id === NAMES) {
    return RESOLVED_NAMES;
  }
  return id.startsWith(VIRTUAL) ? RESOLVED + id.slice(VIRTUAL.length) : undefined;
}

/** The served modules a catalog file is read into. */
export function modulesReading(file: string): string[] {
  const own = RESOLVED + file;
  return file === LABEL_NAMESPACE ? [own, RESOLVED_NAMES] : [own];
}

function catalogFile(id: string, index: CatalogIndex): string | undefined {
  const file = id.startsWith(RESOLVED) ? id.slice(RESOLVED.length) : undefined;
  return file !== undefined && index.keys.has(file) ? file : undefined;
}

export interface ServedCatalogs {
  index: CatalogIndex;
  eager: boolean;
}

export function loadVirtual(id: string, { index, eager }: ServedCatalogs): string | undefined {
  const { root, files, source } = index;
  if (id === RESOLVED_NAMES) {
    return `export default ${JSON.stringify(localeNames(root, files))};\n`;
  }
  const file = catalogFile(id, index);
  if (file === undefined) {
    return undefined;
  }
  const complete = completeLocales(root, file, files, source);
  return renderCatalogModule({ root, file, files, eager, complete });
}
