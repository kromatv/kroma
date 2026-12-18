import fs from 'node:fs';
import path from 'node:path';
import { productLocales } from '@kromatv/build-info';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const StringCatalog = z.object({
  sourceLanguage: z.literal('en'),
  strings: z.record(
    z.string(),
    z.object({
      localizations: z.record(
        z.string(),
        z.object({ stringUnit: z.object({ value: z.string() }) }),
      ),
    }),
  ),
});

const intents = path.join(__dirname, 'app-intents');
const CATALOGS = ['AppShortcuts.xcstrings', 'Localizable.xcstrings'];
const languages = productLocales(path.join(__dirname, '..', '..'));

const catalog = (name: string) =>
  StringCatalog.parse(JSON.parse(fs.readFileSync(path.join(intents, name), 'utf8')));

const swift = fs
  .readdirSync(intents)
  .filter((file) => file.endsWith('.swift'))
  .map((file) => fs.readFileSync(path.join(intents, file), 'utf8'))
  .join('\n');

const SHOWN =
  /(?:title:|shortTitle:|LocalizedStringResource =|TypeDisplayRepresentation =|IntentDescription\()\s*"([^"\\]+)"/g;

const tokens = (phrase: string) => phrase.match(/\$\{\w+\}/g)?.toSorted() ?? [];

const inSwift = (phrase: string) =>
  phrase
    .replace('${applicationName}', '\\(.applicationName)')
    .replace('${target}', '\\(\\.$target)');

describe('the App Intents string catalogs', () => {
  it.each(CATALOGS)('%s speaks every language the app offers', (name) => {
    const { strings } = catalog(name);

    const missing = Object.entries(strings).flatMap(([key, { localizations }]) =>
      languages
        .filter((language) => !localizations[language]?.stringUnit.value)
        .map((language) => `${key} (${language})`),
    );

    expect(missing).toEqual([]);
  });

  it('keeps the app name and the title in every spoken phrase', () => {
    const { strings } = catalog('AppShortcuts.xcstrings');

    const broken = Object.entries(strings).flatMap(([key, { localizations }]) =>
      Object.entries(localizations)
        .filter(([, { stringUnit }]) => tokens(stringUnit.value).join() !== tokens(key).join())
        .map(([language]) => `${key} (${language})`),
    );

    expect(broken).toEqual([]);
    expect(Object.keys(strings).every((key) => key.includes('${applicationName}'))).toBe(true);
  });

  it('translates the phrases the shortcuts declare and nothing else', () => {
    const phrases = Object.keys(catalog('AppShortcuts.xcstrings').strings);

    expect(phrases.filter((phrase) => !swift.includes(`"${inSwift(phrase)}"`))).toEqual([]);
    expect(swift.match(/\\\(\.applicationName\)/g)).toHaveLength(phrases.length);
  });

  it('translates every word an intent shows and nothing else', () => {
    const shown = new Set([...swift.matchAll(SHOWN)].map(([, text]) => text));

    expect([...shown].toSorted()).toEqual(
      Object.keys(catalog('Localizable.xcstrings').strings).toSorted(),
    );
  });
});
