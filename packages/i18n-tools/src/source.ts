import {
  type Catalog,
  groupMessages,
  type Message,
  namespaceOf,
  variantOf,
} from '@kromatv/i18n/model';

/** The source language of a set: every message, and the file each of its keys is written in.
 *  Read once and shared by every locale measured against it. */
export interface Source {
  readonly locale: string;
  readonly files: ReadonlyMap<string, Catalog>;
  readonly catalog: Catalog;
  readonly messages: ReadonlyMap<string, Message>;
  readonly bases: Set<string>;
  readonly home: ReadonlyMap<string, string>;
}

/** Every file of a locale as one catalog, later files winning a key two of them hold. */
export function merged(files: ReadonlyMap<string, Catalog>): Record<string, string> {
  const all: Record<string, string> = {};
  for (const catalog of files.values()) {
    Object.assign(all, catalog);
  }
  return all;
}

/** Read the source language out of its files. */
export function sourceOf(locale: string, files: ReadonlyMap<string, Catalog>): Source {
  const catalog = merged(files);
  const { messages } = groupMessages(catalog);
  const home = new Map<string, string>(
    [...files].flatMap(([file, own]) => Object.keys(own).map((key) => [key, file])),
  );
  return { locale, files, catalog, messages, bases: new Set(messages.keys()), home };
}

/** The message of the source `key` spells: itself, or the base it is a plural variant of. Null for no message. */
export function baseOf(source: Source, key: string): string | null {
  if (source.bases.has(key)) {
    return key;
  }
  return variantOf(key, source.bases)?.base ?? null;
}

/** The file a key belongs in when a locale is a folder of files: where the source writes it or
 *  its base, else the file named after its namespace. */
export function folderFileOf(source: Source, key: string): string {
  const written = source.home.get(key);
  if (written !== undefined) {
    return written;
  }
  const base = variantOf(key, source.bases)?.base ?? key;
  return source.home.get(base) ?? source.home.get(`${base}_other`) ?? namespaceOf(key);
}

/** `catalog` in the order the source writes its keys, so a diff between two languages lines up. A
 *  variant only the translation has comes right after its base. */
export function inSourceOrder(catalog: Catalog, source: Source): Record<string, string> {
  const rank = new Map(Object.keys(source.catalog).map((key, at) => [key, at]));
  const place = (key: string): [number, number] => {
    const own = rank.get(key);
    if (own !== undefined) {
      return [own, 0];
    }
    const base = baseOf(source, key) ?? key;
    return [rank.get(base) ?? rank.get(`${base}_other`) ?? rank.size, 1];
  };
  const entries = Object.entries(catalog).sort(([a], [b]) => {
    const [at, after] = place(a);
    const [other, otherAfter] = place(b);
    return at - other || after - otherAfter || (a < b ? -1 : 1);
  });
  return Object.fromEntries(entries);
}

/** `catalog` less the keys `drops` picks. */
export function without(catalog: Catalog, drops: (key: string) => boolean): Record<string, string> {
  return Object.fromEntries(Object.entries(catalog).filter(([key]) => !drops(key)));
}

/** `catalog`, or a new one, with `key` added where a file kept in key order would have it. */
export function inserted(
  catalog: Catalog | undefined,
  key: string,
  text: string,
): Record<string, string> {
  const entries = Object.entries(catalog ?? {});
  const at = entries.findIndex(([other]) => other > key);
  entries.splice(at === -1 ? entries.length : at, 0, [key, text]);
  return Object.fromEntries(entries);
}
