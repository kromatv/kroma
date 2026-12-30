import { gzipSync } from 'node:zlib';
import { z } from 'zod';

const DAY = 24 * 60 * 60;

/** What `wrangler kv key list` prints. */
export const KeptKeys = z.array(
  z.object({ name: z.string().nonempty(), expiration: z.number().int().optional() }),
);

export type KeptKey = z.infer<typeof KeptKeys>[number];

/** When a build is kept, as `Date.now()` says it, and for how many days after. */
export interface KeptFor {
  now: number;
  days: number;
}

const staysKept =
  ({ now, days }: KeptFor) =>
  (key: KeptKey) =>
    key.expiration === undefined || key.expiration - now / 1000 > (days * DAY) / 2;

function toKeep(files: readonly string[], kept: readonly KeptKey[], time: KeptFor): string[] {
  const safe = new Set(kept.filter(staysKept(time)).map((key) => key.name));
  return files.filter((file) => !safe.has(file));
}

/** One file as `wrangler kv bulk put` reads it. */
export interface KeptEntry {
  key: string;
  value: string;
  base64: true;
  expiration_ttl: number;
  metadata: { type: string; gzip: true };
}

/** A file of a build, with the type a browser is told. */
export interface BuiltFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

const entryFor =
  (days: number) =>
  ({ name, type, bytes }: BuiltFile): KeptEntry => ({
    key: name,
    value: gzipSync(bytes).toString('base64'),
    base64: true,
    expiration_ttl: days * DAY,
    metadata: { type, gzip: true },
  });

/** Where the files are kept, and the build they come from. */
export interface KeptStore {
  list: () => Promise<KeptKey[]>;
  put: (entries: readonly KeptEntry[]) => Promise<void>;
  read: (file: string) => Promise<BuiltFile>;
}

/** Copies the files of a build that the store lacks, or would forget before half of the days are
 *  over, and says which. The files of a build are then there for half of the days at least, even
 *  when the next build comes late. */
export async function keepFiles(
  files: readonly string[],
  store: KeptStore,
  time: KeptFor,
): Promise<string[]> {
  if (files.length === 0) {
    throw new Error('the build has no file to keep: build the site first');
  }
  const missing = toKeep(files, await store.list(), time);
  if (missing.length > 0) {
    const read = await Promise.all(missing.map(store.read));
    await store.put(read.map(entryFor(time.days)));
  }
  return missing;
}
