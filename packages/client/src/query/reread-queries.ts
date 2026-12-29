import { createKromaClient } from '../kroma-client';
import type { KeptQuery } from './kept-queries';
import { readsKey } from './query';
import { isNamespace, isRead, startsWith } from './read-at';

function readOf(tree: unknown, steps: readonly unknown[]): (() => Promise<unknown>) | null {
  const [step, ...rest] = steps;
  const next = isNamespace(tree) ? tree[String(step)] : undefined;
  if (isRead(next)) {
    return () => next(...rest);
  }
  return next ? readOf(next, rest) : null;
}

async function readAgain(query: KeptQuery, baseUrl: string): Promise<KeptQuery | null> {
  const prefix = readsKey(baseUrl);
  if (!startsWith(query.key, prefix)) {
    return query;
  }
  const fetch = () => Promise.resolve(new Response(JSON.stringify(query.data)));
  const read = readOf(createKromaClient({ baseUrl, fetch }), query.key.slice(prefix.length));
  try {
    return read && { ...query, data: await read() };
  } catch {
    return null;
  }
}

/** What a device kept under another version of the app, read again as this version reads an
 *  answer of the server at `baseUrl`, so a screen finds every field it draws. An answer that no
 *  longer fits, or that nothing asks for any more, is left out. A key of the app's own passes as
 *  it is. */
export async function rereadQueries(
  kept: readonly KeptQuery[],
  baseUrl: string,
): Promise<KeptQuery[]> {
  const reread = await Promise.all(kept.map((query) => readAgain(query, baseUrl)));
  return reread.filter((query) => query !== null);
}
