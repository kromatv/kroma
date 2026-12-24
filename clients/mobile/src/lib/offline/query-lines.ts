import { hashKey, type QueryKey } from '@tanstack/react-query';
import { z } from 'zod';

const MAX_KEPT = 2000;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const RETIRED = new Set([hashKey(['genreCatalogue'])]);

const KeptKey = z.array(z.unknown());

/** One answer the phone keeps, and when it came. */
export interface KeptQuery {
  key: QueryKey;
  data: unknown;
  at: number;
}

/** A kept answer as a line of text. An empty `body` says the answer already
 *  held still stood at `at`. */
export interface QueryLine {
  hash: string;
  at: number;
  body: string;
}

/** The whole line of an answer. */
export function queryLine({ key, data, at }: KeptQuery): QueryLine {
  return { hash: hashKey(key), at, body: JSON.stringify(data) };
}

/** `lines` as text, a row each: JSON holds no raw tab or line break. */
export function writeLines(lines: readonly QueryLine[]): string {
  return lines.map(({ hash, at, body }) => `\n${hash}\t${at}\t${body}`).join('');
}

function parseRow(row: string): QueryLine {
  const [hash = '', at = '', body = ''] = row.split('\t');
  return { hash, at: Number(at), body };
}

function merged(held: QueryLine | undefined, line: QueryLine): QueryLine | undefined {
  if (line.body) {
    return line;
  }
  return held && { ...held, at: Math.max(held.at, line.at) };
}

/** What each read in `text` last answered, newest first: at most two thousand,
 *  none older than three months at `now`, and none this version stopped asking. */
export function newestLines(text: string, now: number): QueryLine[] {
  const newest = new Map<string, QueryLine>();
  for (const line of text.split('\n').map(parseRow)) {
    const next = merged(newest.get(line.hash), line);
    if (next) {
      newest.set(line.hash, next);
    }
  }
  return [...newest.values()]
    .filter((line) => now - line.at <= MAX_AGE_MS && !RETIRED.has(line.hash))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_KEPT);
}

/** The answer a line holds, or null for a line the app closed in the middle of. */
export function readLine({ hash, at, body }: QueryLine): KeptQuery | null {
  try {
    return { key: KeptKey.parse(JSON.parse(hash)), data: JSON.parse(body), at };
  } catch {
    return null;
  }
}
