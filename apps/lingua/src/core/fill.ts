import { baseOf, folderFileOf, inSourceOrder, type Source } from '@kromatv/i18n-tools/source';
import type { Messages } from './catalog';
import { localeFiles, type Shelf, writeCatalog } from './shelf';

/** Translations to write into one locale: a key, a plural variant included, and its text. */
export interface Filling {
  readonly locale: string;
  readonly entries: Readonly<Messages>;
}

/** Write translations into the files the source keeps their keys in, as i18n-tools' `fill` does. Returns the messages written, each by its base key. */
export function fill(shelf: Shelf, source: Source, filling: Filling): string[] {
  const files = localeFiles(shelf, filling.locale);
  const touched = new Map<string, Messages>();
  const written: string[] = [];
  for (const [key, text] of Object.entries(filling.entries)) {
    const base = baseOf(source, key);
    if (base === null) {
      continue;
    }
    const file = folderFileOf(source, key);
    touched.set(file, { ...files.get(file), ...touched.get(file), [key]: text });
    written.push(base);
  }
  for (const [file, messages] of touched) {
    const at = { locale: filling.locale, file, source: source.locale };
    writeCatalog(shelf, at, inSourceOrder(messages, source));
  }
  return written;
}
