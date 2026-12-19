import fs from 'node:fs';
import path from 'node:path';
import { productLocales } from '@kromatv/build-info';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { POSTER_KEY } from './src/lib/intents/title-catalog';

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
const languages = productLocales(path.join(__dirname, '..', '..'));

const catalog = (name: string) =>
  StringCatalog.parse(JSON.parse(fs.readFileSync(path.join(intents, name), 'utf8')));

const STRINGS_LINE = /^"((?:[^"\\]|\\.)*)" = "((?:[^"\\]|\\.)*)";$/;

const unquote = (text: string) => text.replaceAll(/\\(.)/g, '$1');

function spokenPhrases(language: string): Map<string, string> {
  const file = path.join(intents, `${language}.lproj`, 'AppShortcuts.strings');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
  const pairs = lines.filter(Boolean).map((line) => STRINGS_LINE.exec(line) ?? ['', '', '']);
  return new Map(
    pairs.map(([, key = '', value = '']): [string, string] => [unquote(key), unquote(value)]),
  );
}

const phrases = [...spokenPhrases('en').keys()];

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

describe('the App Intents strings', () => {
  it('Localizable.xcstrings speaks every language the app offers', () => {
    const { strings } = catalog('Localizable.xcstrings');

    const missing = Object.entries(strings).flatMap(([key, { localizations }]) =>
      languages
        .filter((language) => !localizations[language]?.stringUnit.value)
        .map((language) => `${key} (${language})`),
    );

    expect(missing).toEqual([]);
  });

  it.each(languages)('says every spoken phrase in %s', (language) => {
    const spoken = spokenPhrases(language);

    expect([...spoken.keys()].toSorted()).toEqual(phrases.toSorted());
    expect([...spoken.values()].every(Boolean)).toBe(true);
  });

  it('keeps the app name and the title in every spoken phrase', () => {
    const broken = languages.flatMap((language) =>
      [...spokenPhrases(language)]
        .filter(([key, value]) => tokens(value).join() !== tokens(key).join())
        .map(([key]) => `${key} (${language})`),
    );

    expect(broken).toEqual([]);
    expect(phrases.every((phrase) => phrase.includes('${applicationName}'))).toBe(true);
  });

  it('translates the phrases the shortcuts declare and nothing else', () => {
    expect(phrases.filter((phrase) => !swift.includes(`"${inSwift(phrase)}"`))).toEqual([]);
    expect(swift.match(/\\\(\.applicationName\)/g)).toHaveLength(phrases.length);
  });

  it('translates every word an intent shows and nothing else', () => {
    const shown = new Set([...swift.matchAll(SHOWN)].map(([, text]) => text));

    expect([...shown].toSorted()).toEqual(
      Object.keys(catalog('Localizable.xcstrings').strings).toSorted(),
    );
  });

  it('reads the poster under the record field the catalog writes it to', () => {
    expect(swift).toContain(`static let posterKey = "${POSTER_KEY}"`);
    expect(swift).toContain('Name("AppIntentsSetup")');
    expect(swift).toContain('AsyncFunction("keepPosters")');
  });
});
