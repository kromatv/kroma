import { app, files, small, words } from 'virtual:kroma-example';
import type { AppWord } from '#site/lib/developers/app-words';
import type { ExamplePath, SmallName, SourceFile } from '#site/lib/developers/example-files';
import { type Excerpt, excerpt } from '#site/lib/developers/excerpt';
import { getLocale } from '#site/lib/i18n';

function fileAt(among: readonly SourceFile[], path: string): SourceFile {
  const file = among.find((one) => one.path === path);
  if (!file) {
    throw new Error(`The example has no ${path}`);
  }
  return file;
}

/** A file of the example module, whole. */
export function exampleFile(path: ExamplePath): SourceFile {
  return fileAt(files, path);
}

/** A file of one of the smaller examples, whole. */
export function smallFile(name: SmallName, path: string): SourceFile {
  return fileAt(small[name], path);
}

/** The part of a file of the example that starts at `anchor`. */
export function exampleCode(path: ExamplePath, anchor: string): Excerpt {
  return excerpt(exampleFile(path), anchor);
}

/** What the example module says in the reader's language, from its own catalog. */
export function exampleWords(key: string, values: Record<string, string | number> = {}): string {
  const message = words[getLocale()][key] ?? key;
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    message,
  );
}

/** What KROMA itself says in the reader's language, from the app's catalog. */
export function appWords(word: AppWord): string {
  return app[getLocale()][word];
}
