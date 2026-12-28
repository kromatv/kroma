import fs from 'node:fs';
import path from 'node:path';
import { productLocales, productMessage } from '@kromatv/build-info';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { POSTER_KEY, SUMMARY_KEY } from './src/lib/intents/title-catalog';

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
const repoRoot = path.join(__dirname, '..', '..');
const languages = productLocales(repoRoot);
const unopened = productMessage(repoRoot, 'push.unopened');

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

const tokens = (phrase: string) => [...(phrase.match(/\$\{\w+\}/g) ?? [])].sort();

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

    expect([...spoken.keys()].sort()).toEqual([...phrases].sort());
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

  it('translates every word an intent shows, what an unopened push says and nothing else', () => {
    const shown = new Set([unopened.en, ...[...swift.matchAll(SHOWN)].map(([, text]) => text)]);

    expect([...shown].sort()).toEqual(Object.keys(catalog('Localizable.xcstrings').strings).sort());
  });

  it('reads the poster and the summary under the record fields the catalog writes', () => {
    expect(swift).toContain(`static let posterKey = "${POSTER_KEY}"`);
    expect(swift).toContain(`static let summaryKey = "${SUMMARY_KEY}"`);
    expect(swift).toContain('Name("AppIntentsSetup")');
    expect(swift).toContain('AsyncFunction("keepPosters")');
    expect(swift).toContain('AsyncFunction("showTitles")');
  });
});

function androidFolder(language: string): string {
  if (language === 'en') {
    return 'values';
  }
  return language.includes('-')
    ? `values-b+${language.replaceAll('-', '+')}`
    : `values-${language}`;
}

describe('a push the phone could not open', () => {
  const resources = path.join(__dirname, 'modules/push-seal/android/src/main/res');

  it('is asked for by the relay under a text the iPhone app holds', () => {
    const relay = fs.readFileSync(
      path.join(repoRoot, 'packages/push-relay/worker/notification.ts'),
      'utf8',
    );

    expect(relay).toContain(`'loc-key': '${unopened.en}'`);
  });

  it.each(languages)('says the same thing on both phones in %s', (language) => {
    const { strings } = catalog('Localizable.xcstrings');
    const android = fs.readFileSync(
      path.join(resources, androidFolder(language), 'strings.xml'),
      'utf8',
    );

    const iphone = strings['New notification']?.localizations[language]?.stringUnit.value;

    expect(iphone).toBe(unopened[language]);
    expect(android).toContain(`<string name="push_unopened">${unopened[language]}</string>`);
  });
});

describe('a tap on a Spotlight result', () => {
  const taps = path.join(__dirname, 'modules', 'spotlight-taps');
  const subscriber = fs.readFileSync(
    path.join(taps, 'ios', 'SpotlightTapSubscriber.swift'),
    'utf8',
  );
  const config = z
    .object({ apple: z.object({ appDelegateSubscribers: z.array(z.string()) }) })
    .parse(JSON.parse(fs.readFileSync(path.join(taps, 'expo-module.config.json'), 'utf8')));

  it('asks the app to open the title, as Siri does', () => {
    expect(swift).toContain('dispatch(name: "openTitle"');
    expect(subscriber).toContain('dispatch(name: "openTitle"');
  });

  it('is heard by the subscriber the module declares', () => {
    expect(config.apple.appDelegateSubscribers).toEqual(['SpotlightTapSubscriber']);
    expect(subscriber).toContain('class SpotlightTapSubscriber: ExpoAppDelegateSubscriber');
  });
});

describe('a button of a Live Activity', () => {
  const extension = fs.readFileSync(
    path.join(
      repoRoot,
      'packages/widgets/ios-extension/Sources/KromaActivitiesUI/PressActivityIntent.swift',
    ),
    'utf8',
  );
  const app = fs.readFileSync(path.join(intents, 'PressActivityIntent.swift'), 'utf8');

  it('is the same intent in the widget extension and in the app, which iOS then runs', () => {
    for (const source of [extension, app]) {
      expect(source).toContain('struct PressActivityIntent: LiveActivityIntent {');
      expect(source).toMatch(/@Parameter\(title: "Button"\)\s+var button: String/);
    }
  });
});
