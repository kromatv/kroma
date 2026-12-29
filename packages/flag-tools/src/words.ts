import { type CatalogSet, createMessage, readSource, removeMessage } from '@kromatv/i18n-tools';

/** What a person reads of a feature: its name, and a sentence on what it does. */
export interface Words {
  readonly name: string;
  readonly hint: string;
}

/** What a person reads of a feature, by language. */
export type WordsByLanguage = Readonly<Record<string, Words>>;

const keysOf = (flag: string) => ({ name: `flags.${flag}`, hint: `flags.${flag}Hint` });

/** What the source language says of a flag, empty where it says nothing. */
export function wordsOf(set: CatalogSet, flag: string): Words {
  const { catalog } = readSource(set);
  const { name, hint } = keysOf(flag);
  return { name: catalog[name] ?? '', hint: catalog[hint] ?? '' };
}

export function writeWords(set: CatalogSet, flag: string, words: WordsByLanguage): void {
  const keys = keysOf(flag);
  for (const part of ['name', 'hint'] as const) {
    const texts = Object.entries(words).map(([locale, said]) => [locale, said[part]]);
    createMessage(set, keys[part], Object.fromEntries(texts), 'flags');
  }
}

export function removeWords(set: CatalogSet, flag: string): void {
  const { catalog } = readSource(set);
  for (const key of Object.values(keysOf(flag)).filter((name) => catalog[name] !== undefined)) {
    removeMessage(set, key);
  }
}
