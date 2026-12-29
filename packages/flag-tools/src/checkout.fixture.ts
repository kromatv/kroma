import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Context } from './context.ts';
import { type Flags, writeFlags } from './list.ts';
import { renderRust } from './rust.ts';

export const LIST = 'packages/client/src/api/flags/flags.json';
export const RUST = 'server/crates/kroma-domain/src/flags/declared.rs';
const LOCALES = 'packages/core/src/locales';

const WORDS = {
  en: { 'flags.rooms': 'Rooms', 'flags.roomsHint': 'Watch with others.' },
  fr: { 'flags.rooms': 'Salons', 'flags.roomsHint': 'Regardez à plusieurs.' },
};

/** A checkout on disk with one flag, `rooms`, and what a command said
 *  and asked. */
export interface Checkout {
  context: Context;
  said: string[];
  asked: string[];
  put: (path: string, text: string) => void;
  read: (path: string) => string;
  words: (locale: string) => unknown;
}

const ONE_FLAG: Flags = { rooms: 'released' };

function person(answers: readonly string[], asked: string[]): Context['ask'] {
  const left = [...answers];
  return (question, suggestion) => {
    asked.push(question);
    return left.shift() || (suggestion ?? null);
  };
}

/** A person at the terminal who types `answers`, one for each question, and
 *  takes the suggestion for an answer of `''`. Nobody is there without any. */
export function checkout(flags: Flags = ONE_FLAG, answers: string[] = []): Checkout {
  const root = mkdtempSync(join(tmpdir(), 'kroma-flag-tools-'));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  put(LIST, '{}');
  writeFlags(root, flags);
  put(RUST, renderRust(flags));
  for (const [locale, words] of Object.entries(WORDS)) {
    put(`${LOCALES}/${locale}/flags.json`, JSON.stringify(words));
  }
  const said: string[] = [];
  const asked: string[] = [];
  const context: Context = {
    root,
    set: { name: 'app', dir: join(root, LOCALES), layout: 'folder', project: { source: 'en' } },
    print: (text) => said.push(text),
    ask: person(answers, asked),
  };
  const words = (locale: string) => {
    const path = `${LOCALES}/${locale}/flags.json`;
    return existsSync(join(root, path)) ? JSON.parse(read(path)) : {};
  };
  return { context, said, asked, put, read, words };
}
