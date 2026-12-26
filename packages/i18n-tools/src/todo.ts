import {
  groupMessages,
  type Message,
  type PluralCategory,
  pluralCategories,
} from '@kromatv/i18n/model';
import { noteFor, readNotes } from './notes.ts';
import { type CatalogSet, readFiles } from './set.ts';
import { merged, type Source } from './source.ts';
import { inspectLocale, type LocaleStatus, readSource } from './status.ts';

/** One message a translator has left to do. Each language is given as the
 *  text itself, or as its templates by key when the message has plural
 *  variants. */
export interface TodoEntry {
  readonly state: 'missing' | 'outdated';
  readonly source: string | Readonly<Record<string, string>>;
  /** The CLDR plural categories of the language asked for, on a message the
   *  source writes in plural forms. */
  readonly categories?: readonly PluralCategory[];
  /** The same message in the language the translator reads beside the source. */
  readonly reference?: string | Readonly<Record<string, string>>;
  /** What the locale says today, for an outdated message. */
  readonly current?: string | Readonly<Record<string, string>>;
  /** What the project tells a translator about this message. */
  readonly note?: string;
}

export interface TodoOptions {
  /** A second language to show beside the source, where it has the message. */
  readonly reference?: string;
  /** Only the keys that start with one of these. */
  readonly prefixes?: readonly string[];
}

function shown(message: Message): string | Readonly<Record<string, string>> {
  const { [message.key]: general, ...variants } = message.forms;
  return Object.keys(variants).length === 0 ? String(general) : message.forms;
}

function categoriesFor(
  message: Message,
  locale: string,
): { categories?: readonly PluralCategory[] } {
  const categories = message.selectors.length > 0 ? pluralCategories(locale) : null;
  return categories === null ? {} : { categories };
}

interface Desk {
  readonly locale: string;
  readonly source: Source;
  readonly status: LocaleStatus;
  readonly beside: ReadonlyMap<string, Message>;
  readonly notes: ReturnType<typeof readNotes>;
}

function entryFor(desk: Desk, original: Message, state: TodoEntry['state']): TodoEntry {
  const { key } = original;
  const second = desk.beside.get(key);
  const current = state === 'outdated' ? desk.status.messages.get(key) : undefined;
  const note = noteFor(desk.notes, key);
  return {
    state,
    source: shown(original),
    ...categoriesFor(original, desk.locale),
    ...(second?.forms[key] === undefined ? {} : { reference: shown(second) }),
    ...(current ? { current: shown(current) } : {}),
    ...(note === undefined ? {} : { note }),
  };
}

function besideOf(set: CatalogSet, source: Source, reference: string): Desk['beside'] {
  return groupMessages(merged(readFiles(set, reference)), source.bases).messages;
}

/**
 * What `locale` has left to translate in `set`, outdated messages first: the
 * hand-off to a translator, who answers with a flat `{ "key": "text" }` file
 * that `fill` writes back.
 */
export function todo(
  set: CatalogSet,
  locale: string,
  { reference = locale, prefixes = [] }: TodoOptions = {},
): Record<string, TodoEntry> {
  const source = readSource(set);
  const status = inspectLocale(set, source, locale);
  const reads = reference !== source.locale && reference !== locale;
  const beside = reads ? besideOf(set, source, reference) : new Map<string, Message>();
  const desk: Desk = { locale, source, status, beside, notes: readNotes(set) };
  const wanted = (key: string) =>
    prefixes.length === 0 || prefixes.some((prefix) => key.startsWith(prefix));
  const entries: Record<string, TodoEntry> = {};
  const add = (keys: readonly string[], state: TodoEntry['state']) => {
    const asked = new Set(keys.filter(wanted));
    for (const original of [...source.messages.values()].filter(({ key }) => asked.has(key))) {
      entries[original.key] = entryFor(desk, original, state);
    }
  };
  add(status.outdated, 'outdated');
  add(status.missing, 'missing');
  return entries;
}
