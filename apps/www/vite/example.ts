import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { z } from 'zod';
import { APP_WORDS } from '../src/lib/developers/app-words.ts';
import { EXAMPLE_FILES, type SourceFile } from '../src/lib/developers/example-files.ts';
import { LOCALES } from '../src/lib/locales.ts';
import { type SourceLanguage, sourceHighlighter } from './highlight.ts';

const VIRTUAL_ID = 'virtual:kroma-example';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const ROOT = fileURLToPath(new URL('../../../packages/cli/examples/tonight', import.meta.url));
const APP = fileURLToPath(new URL('../../../packages/core/src/locales', import.meta.url));

const LANGUAGE_OF: Record<string, SourceLanguage> = {
  '.rs': 'rust',
  '.tsx': 'tsx',
  '.ts': 'typescript',
  '.json': 'json',
  '.sql': 'sql',
  '.toml': 'toml',
};

const Words = z.record(z.string(), z.string());

function languageOf(path: string): SourceLanguage {
  const language = LANGUAGE_OF[extname(path)];
  if (!language) {
    throw new Error(`No language is known for ${path}`);
  }
  return language;
}

async function readFiles(): Promise<SourceFile[]> {
  const highlight = await sourceHighlighter();
  return EXAMPLE_FILES.map((path) => {
    const code = readFileSync(join(ROOT, path), 'utf8').trimEnd();
    return { path, code, lines: highlight(code, languageOf(path)) };
  });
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
      const words = catalog[key] ?? catalog[key.replace(/_one$/, '')];
      if (!words) {
        throw new Error(`The app does not say ${key} in ${locale}`);
      }
      return [name, words];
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
  const parts = {
    files: await readFiles(),
    words: readWords(),
    app: readAppWords(),
    icon: readIcon(),
  };
  return Object.entries(parts)
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
    .join('\n');
}

/** Serves `virtual:kroma-example`: the files of the module the developer page
 *  builds, highlighted at build time, and what it and the app
 *  say in every language. */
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
      for (const path of EXAMPLE_FILES) {
        this.addWatchFile(join(ROOT, path));
      }
      return exampleSource();
    },
  } satisfies Plugin;
}
