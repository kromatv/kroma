import { app, files, icon, small, words } from 'virtual:kroma-example';
import { describe, expect, it, vi } from 'vitest';
import { EXAMPLE_FILES, SMALL_FILES } from '../src/lib/developers/example-files';
import { LOCALES } from '../src/lib/locales';
import { examplePlugin } from './example';

describe('examplePlugin', () => {
  it('claims its own module and leaves every other one', () => {
    const plugin = examplePlugin();
    const addWatchFile = vi.fn();

    expect(plugin.resolveId('virtual:kroma-example')).toBe('\0virtual:kroma-example');
    expect(plugin.resolveId('react')).toBeNull();
    expect(plugin.load.call({ addWatchFile }, 'react')).toBeNull();
    expect(addWatchFile).not.toHaveBeenCalled();
  });

  it('serves the same example it is asked for again, and watches its files', async () => {
    const addWatchFile = vi.fn();

    const source = await examplePlugin().load.call({ addWatchFile }, '\0virtual:kroma-example');

    expect(source).toContain(`export const files = ${JSON.stringify(files)};`);
    expect(source).toContain(`export const app = ${JSON.stringify(app)};`);
    expect(addWatchFile).toHaveBeenCalledTimes(
      EXAMPLE_FILES.length + Object.values(SMALL_FILES).flat().length,
    );
  });

  it('serves the files of each smaller example', () => {
    const paths = Object.entries(small).map(([name, own]) => [name, own.map(({ path }) => path)]);

    expect(Object.fromEntries(paths)).toEqual(SMALL_FILES);
  });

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
    expect(Object.keys(words)).toEqual([...LOCALES]);
    for (const said of Object.values(words)) {
      expect(Object.keys(said)).toEqual(Object.keys(words.en));
    }
    expect(Object.keys(app)).toEqual([...LOCALES]);
    expect(
      Object.values(app)
        .flatMap((said) => Object.values(said))
        .every(Boolean),
    ).toBe(true);
  });

  it('gives the icon as an address an image takes', () => {
    expect(icon).toMatch(/^data:image\/svg\+xml,/);
  });
});
