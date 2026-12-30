import { z } from 'zod';

const DAY = 24 * 60 * 60;

const KEPT_SECONDS = 2 * DAY;

const RENEWED_BELOW = DAY;

/** What `wrangler kv key list` prints. */
export const KeptKeys = z.array(
  z.object({ name: z.string().nonempty(), expiration: z.number().int().optional() }),
);

export type KeptKey = z.infer<typeof KeptKeys>[number];

const staysKept = (now: number) => (key: KeptKey) =>
  key.expiration === undefined || key.expiration - now > RENEWED_BELOW;

function toKeep(files: readonly string[], kept: readonly KeptKey[], now: number): string[] {
  const safe = new Set(kept.filter(staysKept(now)).map((key) => key.name));
  return files.filter((file) => !safe.has(file));
}

/** One file as `wrangler kv bulk put` reads it. */
export interface KeptEntry {
  key: string;
  value: string;
  base64: true;
  expiration_ttl: number;
  metadata: { type: string };
}

/** A file of a build, with the type a browser is told. */
export interface BuiltFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

function entryOf({ name, type, bytes }: BuiltFile): KeptEntry {
  return {
    key: name,
    value: Buffer.from(bytes).toString('base64'),
    base64: true,
    expiration_ttl: KEPT_SECONDS,
    metadata: { type },
  };
}

/** Where the files are kept, and the build they come from. */
export interface KeptStore {
  list: () => Promise<KeptKey[]>;
  put: (entries: readonly KeptEntry[]) => Promise<void>;
  read: (file: string) => Promise<BuiltFile>;
}

/** Copies the files of a build that the store lacks, or would forget within a day of `now`, in
 *  seconds, and says which. */
export async function keepFiles(
  files: readonly string[],
  store: KeptStore,
  now: number,
): Promise<string[]> {
  if (files.length === 0) {
    throw new Error('the build has no file to keep: build the site first');
  }
  const missing = toKeep(files, await store.list(), now);
  if (missing.length > 0) {
    const read = await Promise.all(missing.map(store.read));
    await store.put(read.map(entryOf));
  }
  return missing;
}
