import { app, files, icon, words } from 'virtual:kroma-example';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_FILES } from '../src/lib/developers/example-files';
import { LOCALES } from '../src/lib/locales';

describe('examplePlugin', () => {
  it('serves every file, coloured without losing a character', () => {
    expect(files.map(({ path }) => path)).toEqual([...EXAMPLE_FILES]);
    for (const { code, lines } of files) {
      const read = lines.map((line) => line.map(({ text }) => text).join('')).join('\n');
      expect(read).toBe(code);
    }
  });

  it('tells a keyword from a string and a call', () => {
    const kept = files.find(({ path }) => path === 'server/src/kept.rs');
    const kinds = new Set(kept?.lines.flat().map(({ kind }) => kind));

    expect([...kinds]).toEqual(expect.arrayContaining(['keyword', 'string', 'call', 'type']));
  });

  it('speaks every language of the site, for the module and for the app', () => {
    const english = Object.keys(words.en ?? {});
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale] ?? {})).toEqual(english);
      expect(Object.values(app[locale] ?? {}).every(Boolean)).toBe(true);
    }
  });

  it('gives the icon as an address an image takes', () => {
    expect(icon).toMatch(/^data:image\/svg\+xml,/);
  });
});
