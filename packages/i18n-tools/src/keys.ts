import { readFileSync, writeFileSync } from 'node:fs';
import { namespaceOf, namespaceOfFile, variantOf } from '@kromatv/i18n/model';
import { fill, refuseForeign, syncSet } from './edit.ts';
import { readLock, writeLock } from './lock.ts';
import {
  type CatalogSet,
  isLocaleTag,
  localesOf,
  lockPath,
  readFiles,
  WHOLE,
  writeCatalog,
} from './set.ts';
import { baseOf, inserted, type Source, without } from './source.ts';
import { fileOf, readSource } from './status.ts';

function sharedPrefix(a: string, b: string): number {
  let length = 0;
  while (length < a.length && a[length] === b[length]) {
    length += 1;
  }
  return length;
}

/**
 * The file a message that does not exist yet goes in: its base's for a plural
 * variant, else, where its namespace is split, the file whose keys look most
 * like it, so `admin.backupRetention` lands beside `admin.backupNow`.
 */
export function homeFor(set: CatalogSet, source: Source, key: string): string {
  if (set.layout === 'flat') {
    return WHOLE;
  }
  if (baseOf(source, key) !== null) {
    return fileOf(set, source, key);
  }
  let best = namespaceOf(key);
  let score = -1;
  for (const [known, file] of source.home) {
    if (namespaceOfFile(file) !== namespaceOf(key)) {
      continue;
    }
    const shared = sharedPrefix(known, key);
    if (shared > score) {
      score = shared;
      best = file;
    }
  }
  return best;
}

export interface Created {
  readonly file: string;
  readonly locales: string[];
}

/**
 * Write a new message: `texts` maps a locale to its text and has to include
 * the source language, which is where a message starts to exist. Refuses a key
 * that is already one.
 */
export function createMessage(
  set: CatalogSet,
  key: string,
  texts: Readonly<Record<string, string>>,
  file?: string,
): Created {
  const source = readSource(set);
  const written = texts[source.locale];
  if (!written) {
    throw new Error(`a message starts in ${source.locale}: give its text first`);
  }
  if (source.catalog[key] !== undefined) {
    throw new Error(`${key} already exists`);
  }
  const home = file ?? homeFor(set, source, key);
  refuseForeign(set, home, key);
  const catalog = readFiles(set, source.locale).get(home);
  writeCatalog(set, source.locale, home, inserted(catalog, key, written));
  const locales = [source.locale];
  const translations = Object.entries(texts).filter(([locale]) => locale !== source.locale);
  for (const [locale, text] of translations) {
    if (!isLocaleTag(locale)) {
      throw new Error(`"${locale}" is not a language tag`);
    }
    fill(set, locale, { [key]: text });
    locales.push(locale);
  }
  syncSet(set);
  return { file: home, locales };
}

function formsOf(message: string): (key: string) => boolean {
  const bases = new Set([message]);
  return (key) => key === message || variantOf(key, bases)?.base === message;
}

function renameIn(
  set: CatalogSet,
  locale: string,
  { from, to, home }: { from: string; to: string; home: string | null },
): boolean {
  const files = readFiles(set, locale);
  const isForm = formsOf(from);
  const touched = new Set<string>();
  for (const [file, catalog] of files) {
    const into = home ?? file;
    files.set(file, without(catalog, isForm));
    for (const [key, text] of Object.entries(catalog).filter(([name]) => isForm(name))) {
      files.set(into, inserted(files.get(into), `${to}${key.slice(from.length)}`, text));
      touched.add(file).add(into);
    }
  }
  for (const [file, catalog] of [...files].filter(([name]) => touched.has(name))) {
    writeCatalog(set, locale, file, catalog);
  }
  return touched.size > 0;
}

function removeIn(set: CatalogSet, locale: string, message: string): boolean {
  const isForm = formsOf(message);
  const holding = [...readFiles(set, locale)].filter(([, catalog]) =>
    Object.keys(catalog).some(isForm),
  );
  for (const [file, catalog] of holding) {
    writeCatalog(set, locale, file, without(catalog, isForm));
  }
  return holding.length > 0;
}

/**
 * Rename a message in every language, its plural variants and its lock
 * entries with it, so no translation is lost and none turns outdated. Returns
 * the locales that had it.
 */
export function renameMessage(set: CatalogSet, from: string, to: string): string[] {
  const source = readSource(set);
  if (!source.bases.has(from)) {
    throw new Error(`${from} is no message`);
  }
  if (source.catalog[to] !== undefined) {
    throw new Error(`${to} already exists`);
  }
  const moves = namespaceOf(from) !== namespaceOf(to);
  const home = moves ? homeFor(set, source, to) : null;
  const touched = localesOf(set)
    .filter(isLocaleTag)
    .filter((locale) => renameIn(set, locale, { from, to, home }));
  for (const locale of touched) {
    if (locale === source.locale) {
      continue;
    }
    const lock = readLock(lockPath(set, locale));
    const entry = lock.get(from);
    if (!entry) {
      continue;
    }
    lock.delete(from);
    lock.set(to, entry);
    writeLock(lockPath(set, locale), lock);
  }
  syncSet(set);
  return touched;
}

/** Delete a message and its plural variants from every language. Returns the
 *  locales that had it. */
export function removeMessage(set: CatalogSet, key: string): string[] {
  const source = readSource(set);
  if (!source.bases.has(key)) {
    throw new Error(`${key} is no message`);
  }
  const touched = localesOf(set)
    .filter(isLocaleTag)
    .filter((locale) => removeIn(set, locale, key));
  syncSet(set);
  return touched;
}

const QUOTES = ["'", '"', '`'];

/** Replace `from` with `to` wherever a file names it as a whole string
 *  literal. Returns the files that changed. */
export function rewriteLiterals(paths: readonly string[], from: string, to: string): string[] {
  return paths.filter((path) => {
    const text = readFileSync(path, 'utf8');
    const next = QUOTES.reduce(
      (code, quote) => code.split(`${quote}${from}${quote}`).join(`${quote}${to}${quote}`),
      text,
    );
    if (next !== text) {
      writeFileSync(path, next);
    }
    return next !== text;
  });
}
