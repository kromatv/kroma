import { readRaw, writeRaw } from '@kromatv/client';

const CONSOLE_PAGE = /^\/admin(?:\/[a-z.-]+)*$/;
const MOMENT = /\d{10}|\d{4}-\d\d-\d\dT/;
const MOST_ASKS = 16;

const keyOf = (page: string) => `kroma.asks:${page}`;

const today = () => new Date().toDateString();

function recordOf(page: string): { day?: string; asks: string[] } {
  const [day, ...asks] = readRaw(keyOf(page))?.split('\n') ?? [];
  return { day, asks: asks.filter((ask) => ask.startsWith('/api/')) };
}

/** Whether what `page` asks the server for is worth keeping: a page of the
 * console asks the same each time it opens. */
export const keepsAsks = (page: string): boolean => CONSOLE_PAGE.test(page);

/** What `page` asked for when this browser last opened it, as addresses under
 * `/api/`. */
export const asksOf = (page: string): string[] => recordOf(page).asks;

/** Keeps the `asks` of a visit to `page`, beside those of its other visits of
 * the day: a page back within seconds asks for less, having the rest still. An
 * ask that names a moment is left out, as it never comes twice. */
export function keepAsks(page: string, asks: readonly string[]): void {
  const { day, asks: before } = recordOf(page);
  const repeated = asks.filter((ask) => !MOMENT.test(ask));
  const all = new Set([...repeated, ...(day === today() ? before : [])]);
  writeRaw(keyOf(page), [today(), ...[...all].slice(0, MOST_ASKS)].join('\n'));
}
