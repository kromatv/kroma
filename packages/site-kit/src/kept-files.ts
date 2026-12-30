import { z } from 'zod';

/** The store of the files that recent builds wrote, as the Worker reads it. */
export interface KeptFiles {
  getWithMetadata: (
    key: string,
    type: 'stream',
  ) => Promise<{ value: ReadableStream<BufferSource> | null; metadata: unknown }>;
}

/** Where the build puts the files whose name changes with their content. */
export const FILES = '/assets/';

const Metadata = z.object({ type: z.string().nonempty(), gzip: z.boolean().default(false) });

const missing = () =>
  new Response('not found', {
    status: 404,
    headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
  });

/** Answers for a hashed file this version of a site does not have. While a deploy spreads, and
 *  in a tab left open since, a page asks for the files of another version: they are in the store.
 *  What is nowhere is never cached, or the browser would remember the hole for a year. */
export async function keptFile(pathname: string, store: KeptFiles): Promise<Response> {
  if (!pathname.startsWith(FILES)) {
    return missing();
  }
  const { value, metadata } = await store.getWithMetadata(pathname.slice(1), 'stream');
  const { data } = Metadata.safeParse(metadata);
  if (!value || !data) {
    return missing();
  }
  const file = data.gzip ? value.pipeThrough(new DecompressionStream('gzip')) : value;
  return new Response(file, {
    headers: {
      'content-type': data.type,
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}
