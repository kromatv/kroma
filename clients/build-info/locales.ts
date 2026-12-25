import fs from 'node:fs';
import path from 'node:path';
import { offeredLocales } from '@kromatv/i18n/project';
import { z } from 'zod';

const CATALOGS = 'packages/core/src/locales';

/** The languages the product offers its readers, the source first: what a
 *  native build ships formatting data and a store localization for. */
export function productLocales(repoRoot: string): string[] {
  return offeredLocales(path.join(repoRoot, CATALOGS));
}

const Messages = z.record(z.string(), z.string());

function readMessage(repoRoot: string, locale: string, key: string): string {
  const file = path.join(repoRoot, CATALOGS, locale, `${key.split('.')[0]}.json`);
  const text = Messages.parse(JSON.parse(fs.readFileSync(file, 'utf8')))[key];
  if (text === undefined) {
    throw new Error(`${file} has no ${key}`);
  }
  return text;
}

/** One message of the core catalogs by the languages the product offers, for
 *  what is shown while no client runs to translate it. */
export function productMessage(repoRoot: string, key: string): Record<string, string> {
  const locales = productLocales(repoRoot);
  return Object.fromEntries(locales.map((locale) => [locale, readMessage(repoRoot, locale, key)]));
}
