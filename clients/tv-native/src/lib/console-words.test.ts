import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { CONSOLE_WORDS } from './console-words';

const ROOT = join(import.meta.dirname, '../../../..');
const LOCALES = join(ROOT, 'packages/core/src/locales');
const SHOWN_ON_TV =
  '{packages/{client,core,kromies,tv,ui}/src,clients/tv-native/src}/**/*.{ts,tsx}';
const NOT_SHOWN = /[/\\]locales[/\\]|\.(?:test|story|demo|fixtures?)\./;
const WORD = /['"`]([a-zA-Z]\w*\.[\w.-]*)(\$\{)?/g;

const catalog = z.record(z.string(), z.string());
const wordsOf = (file: string) =>
  Object.keys(catalog.parse(JSON.parse(readFileSync(join(LOCALES, file), 'utf8'))));

it('leaves out no word that a screen of the television says', () => {
  const leftOut = globSync('fr/**/*.json', { cwd: LOCALES })
    .filter((file) => CONSOLE_WORDS.test(join(LOCALES, file)))
    .flatMap(wordsOf);
  const said = globSync(SHOWN_ON_TV, { cwd: ROOT })
    .filter((file) => !NOT_SHOWN.test(file))
    .map((file) => readFileSync(join(ROOT, file), 'utf8'))
    .flatMap((code) =>
      Array.from(code.matchAll(WORD), ([, word = '', start]) => ({ word, start })),
    );

  const missing = said.filter(({ word, start }) =>
    leftOut.some((key) => (start ? key.startsWith(word) : key === word)),
  );

  expect(leftOut.length).toBeGreaterThan(500);
  expect(missing).toEqual([]);
});

it.each([
  ['fr/admin/modules.json', true],
  ['ja/setup.json', true],
  ['fr/admin.json', false],
  ['fr/player.json', false],
])('knows whether a television has %s', (file, isLeftOut) => {
  expect(CONSOLE_WORDS.test(join(LOCALES, file))).toBe(isLeftOut);
});
