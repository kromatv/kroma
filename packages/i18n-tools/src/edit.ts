import { namespaceOf, namespaceOfFile } from '@kromatv/i18n/model';
import { type Lock, writeLock } from './lock.ts';
import {
  type CatalogSet,
  isLocaleTag,
  type LocaleFiles,
  localesOf,
  lockPath,
  readFiles,
  writeCatalog,
} from './set.ts';
import { baseOf, inserted, inSourceOrder, type Source, without } from './source.ts';
import { fileOf, inspectLocale, readSource } from './status.ts';

function translations(set: CatalogSet, source: Source): string[] {
  return localesOf(set).filter((locale) => locale !== source.locale && isLocaleTag(locale));
}

/**
 * Put every key of `locale` in the file the source language keeps it in, so a
 * namespace split in the source is split the same way everywhere. A key the
 * source does not know stays where it is. Returns the files that moved.
 */
export function mirror(set: CatalogSet, source: Source, locale: string): string[] {
  if (set.layout === 'flat') {
    return [];
  }
  const files = readFiles(set, locale);
  const texts = [...files].flatMap(([file, catalog]) =>
    Object.entries(catalog).map(([key, text]) => {
      const known = source.bases.has(key) || baseOf(source, key);
      return { key, text, file, home: known ? fileOf(set, source, key) : file };
    }),
  );
  if (texts.every(({ file, home }) => file === home)) {
    return [];
  }
  const placed: LocaleFiles = new Map(Array.from(files.keys(), (file) => [file, {}]));
  for (const { key, text, home } of texts) {
    placed.set(home, { ...placed.get(home), [key]: text });
  }
  return [...placed]
    .filter(([file, own]) => writeCatalog(set, locale, file, inSourceOrder(own, source)))
    .map(([file]) => file);
}

export interface Synced {
  /** Locales whose files were rearranged to mirror the source's split. */
  readonly mirrored: string[];
  /** Locales whose lock moved. */
  readonly locked: string[];
}

/** Bring every translation in line with the source: its keys in the files the
 *  source keeps them in, and its lock saying what the files now say. */
export function syncSet(set: CatalogSet): Synced {
  if (!localesOf(set).includes(set.project.source)) {
    return { mirrored: [], locked: [] };
  }
  const source = readSource(set);
  const locales = translations(set, source);
  const mirrored = locales.filter((locale) => mirror(set, source, locale).length > 0);
  const locked = locales.filter((locale) =>
    writeLock(lockPath(set, locale), inspectLocale(set, source, locale).nextLock),
  );
  return { mirrored, locked };
}

/** Throws where `key` does not belong to the namespace `file` holds. */
export function refuseForeign(set: CatalogSet, file: string, key: string): void {
  if (set.layout === 'folder' && namespaceOfFile(file) !== namespaceOf(key)) {
    throw new Error(`${key} cannot live in ${file}.json: its namespace is ${namespaceOf(key)}`);
  }
}

/**
 * Move every message whose key starts with `prefix` into `file`, in the source
 * language and then in every other. This is how a namespace that has grown too
 * long is split: `move(set, 'admin.backup', 'admin/backup')`. The file has to
 * belong to the namespace of the keys, since that is what they are loaded by.
 */
export function move(set: CatalogSet, prefix: string, file: string): string[] {
  if (set.layout === 'flat') {
    throw new Error(`${set.name} keeps one file per language`);
  }
  const source = readSource(set);
  const moving = new Map(
    Object.entries(source.catalog).filter(
      ([key]) => key.startsWith(prefix) && source.home.get(key) !== file,
    ),
  );
  const keys = [...moving.keys()];
  keys.forEach((key) => refuseForeign(set, file, key));
  const files: LocaleFiles = new Map(
    Array.from(readFiles(set, source.locale), ([name, catalog]) => [
      name,
      without(catalog, (key) => moving.has(key)),
    ]),
  );
  for (const [key, text] of moving) {
    files.set(file, inserted(files.get(file), key, text));
  }
  for (const [name, catalog] of files) {
    writeCatalog(set, source.locale, name, catalog);
  }
  syncSet(set);
  return keys;
}

export interface Filled {
  readonly written: string[];
  /** Keys that are no message of the source language, left out. */
  readonly rejected: string[];
}

/**
 * Write translations into the files they belong in: `entries` maps a key, a
 * plural variant included, to its text. A key the source language does not
 * know is refused rather than written, and an empty text removes the key.
 */
export function fill(
  set: CatalogSet,
  locale: string,
  entries: Readonly<Record<string, string>>,
): Filled {
  const source = readSource(set);
  const files = readFiles(set, locale);
  const touched: LocaleFiles = new Map();
  const written: string[] = [];
  const rejected: string[] = [];
  for (const [key, text] of Object.entries(entries)) {
    if (baseOf(source, key) === null) {
      rejected.push(key);
      continue;
    }
    const file = fileOf(set, source, key);
    const catalog = files.get(file) ?? {};
    files.set(file, catalog);
    if (text === '') {
      delete catalog[key];
    } else {
      catalog[key] = text;
    }
    touched.set(file, catalog);
    written.push(key);
  }
  for (const [file, catalog] of touched) {
    writeCatalog(set, locale, file, inSourceOrder(catalog, source));
  }
  return { written, rejected };
}

/** Remove every key the source language has no message for. Returns them. */
export function prune(set: CatalogSet, locale: string): string[] {
  const { strays } = inspectLocale(set, readSource(set), locale);
  const gone = new Set(strays);
  if (gone.size === 0) {
    return [];
  }
  for (const [file, catalog] of readFiles(set, locale)) {
    writeCatalog(
      set,
      locale,
      file,
      without(catalog, (key) => gone.has(key)),
    );
  }
  return [...strays];
}

/** Record that `keys` of `locale` were written by a machine, so the report
 *  keeps them apart until someone has read them. Call it after a sync. */
export function markMachine(set: CatalogSet, locale: string, keys: readonly string[]): void {
  const source = readSource(set);
  const written = new Set(keys.map((key) => baseOf(source, key)));
  const lock: Lock = new Map(inspectLocale(set, source, locale).nextLock);
  for (const [key, entry] of lock) {
    if (written.has(key)) {
      lock.set(key, { ...entry, machine: true });
    }
  }
  writeLock(lockPath(set, locale), lock);
}
