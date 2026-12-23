import { labelKey, stageOf } from '@kromatv/i18n/model';
import { fill } from './edit.ts';
import { languageName } from './language-name.ts';
import {
  type CatalogSet,
  isLocaleTag,
  localesOf,
  readFiles,
  startLocale,
  writeCatalog,
} from './set.ts';
import { inserted } from './source.ts';
import { fileOf, readSource } from './status.ts';

export interface Added {
  readonly locale: string;
  readonly name: string;
  /** The locales that gained a name for the new language. */
  readonly named: string[];
}

interface Label {
  readonly locale: string;
  readonly endonym: string;
  readonly key: string;
  readonly file: string;
}

/**
 * Start a language: its folder, holding the one message every language has to
 * carry, its own name. The source language and every stable one gain their
 * name for it too, so the picker can list it and their promise still holds.
 * It starts as a draft, which the policy file does not have to say. A set
 * that names no language, a module's, gets an empty catalog to fill.
 */
export function addLocale(set: CatalogSet, locale: string, name?: string): Added {
  refuseKnown(set, locale);
  const source = readSource(set);
  const endonym = name ?? languageName(locale, locale) ?? locale;
  if (source.catalog[labelKey(source.locale)] === undefined) {
    startLocale(set, locale);
    return { locale, name: endonym, named: [] };
  }
  const key = labelKey(locale);
  const label: Label = { locale, endonym, key, file: fileOf(set, source, key) };
  nameInSource(set, label);
  writeCatalog(set, locale, label.file, { [key]: endonym });
  return { locale, name: endonym, named: nameInStable(set, label) };
}

function refuseKnown(set: CatalogSet, locale: string): void {
  if (!isLocaleTag(locale)) {
    throw new Error(`"${locale}" is not a language tag, like de or pt-BR`);
  }
  if (localesOf(set).includes(locale)) {
    throw new Error(`${locale} already exists in ${set.name}`);
  }
}

function names(set: CatalogSet, { file, key }: Label, reader: string): boolean {
  return readFiles(set, reader).get(file)?.[key] !== undefined;
}

function nameInSource(set: CatalogSet, label: Label): void {
  const { source } = set.project;
  if (names(set, label, source)) {
    return;
  }
  const { locale, endonym, key, file } = label;
  const catalog = readFiles(set, source).get(file) ?? {};
  const name = languageName(locale, source) ?? endonym;
  writeCatalog(set, source, file, inserted(catalog, key, name));
}

function nameInStable(set: CatalogSet, label: Label): string[] {
  const { locale, endonym, key } = label;
  const named: string[] = [];
  for (const reader of localesOf(set)) {
    const translated = reader !== locale && reader !== set.project.source;
    if (translated && !names(set, label, reader) && stageOf(set.project, reader) === 'stable') {
      fill(set, reader, { [key]: languageName(locale, reader) ?? endonym });
      named.push(reader);
    }
  }
  return named;
}
