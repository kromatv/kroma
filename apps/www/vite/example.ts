import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { z } from 'zod';
import { APP_WORDS } from '../src/lib/developers/app-words.ts';
import {
  EXAMPLE_FILES,
  SMALL_FILES,
  type SourceFile,
} from '../src/lib/developers/example-files.ts';
import { LOCALES } from '../src/lib/locales.ts';
import { Ending, sourceHighlighter } from './highlight.ts';

const VIRTUAL_ID = 'virtual:kroma-example';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const EXAMPLES = fileURLToPath(new URL('../../../packages/cli/examples', import.meta.url));
const ROOT = join(EXAMPLES, 'tonight');
const APP = fileURLToPath(new URL('../../../packages/core/src/locales', import.meta.url));

const Words = z.record(z.string(), z.string());

type Highlight = Awaited<ReturnType<typeof sourceHighlighter>>;

function readFiles(root: string, paths: readonly string[], highlight: Highlight): SourceFile[] {
  return paths.map((path) => {
    const code = readFileSync(join(root, path), 'utf8').trimEnd();
    return { path, code, lines: highlight(code, Ending.parse(extname(path).slice(1))) };
  });
}

function readSmall(highlight: Highlight) {
  return Object.fromEntries(
    Object.entries(SMALL_FILES).map(([name, paths]) => [
      name,
      readFiles(join(EXAMPLES, name), paths, highlight),
    ]),
  );
}

function readCatalog(...path: string[]): z.infer<typeof Words> {
  return Words.parse(JSON.parse(readFileSync(join(...path), 'utf8')));
}

function readWords() {
  return Object.fromEntries(
    LOCALES.map((locale) => [locale, readCatalog(ROOT, 'locales', `${locale}.json`)]),
  );
}

function appWordsIn(locale: string) {
  return Object.fromEntries(
    Object.entries(APP_WORDS).map(([name, [file, key]]) => {
      const catalog = readCatalog(APP, locale, file);
      const words = z.string(`The app does not say ${key} in ${locale}`);
      return [name, words.parse(catalog[key] ?? catalog[key.replace(/_one$/, '')])];
    }),
  );
}

function readAppWords() {
  return Object.fromEntries(LOCALES.map((locale) => [locale, appWordsIn(locale)]));
}

function readIcon(): string {
  const icon = readFileSync(join(ROOT, 'icon.svg'), 'utf8').trim();
  return `data:image/svg+xml,${encodeURIComponent(icon)}`;
}

async function exampleSource(): Promise<string> {
  const highlight = await sourceHighlighter();
  const parts = {
    files: readFiles(ROOT, EXAMPLE_FILES, highlight),
    small: readSmall(highlight),
    words: readWords(),
    app: readAppWords(),
    icon: readIcon(),
  };
  return Object.entries(parts)
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
    .join('\n');
}

function watched(): string[] {
  const small = Object.entries(SMALL_FILES).flatMap(([name, paths]) =>
    paths.map((path) => join(EXAMPLES, name, path)),
  );
  return [...EXAMPLE_FILES.map((path) => join(ROOT, path)), ...small];
}

/** Serves `virtual:kroma-example`: the files of the module the developer page
 *  builds and of the smaller ones, highlighted at build time, and what the
 *  first one and the app say in every language. */
export function examplePlugin() {
  return {
    name: 'kroma-example',
    resolveId(id: string) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(this: { addWatchFile: (path: string) => void }, id: string) {
      if (id !== RESOLVED_ID) {
        return null;
      }
      for (const path of watched()) {
        this.addWatchFile(path);
      }
      return exampleSource();
    },
  } satisfies Plugin;
}
