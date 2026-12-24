import type { KeptQuery } from '@kromatv/client/query';
import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import { jsonFile } from './json-file';

const OldQueries = z.object({
  v: z.literal(1),
  queries: z.array(z.object({ key: z.array(z.unknown()), data: z.unknown(), at: z.number() })),
});

/** The reads in `folder` that an earlier version of the app kept, in one file
 *  it wrote again at each answer. */
export async function readOldQueries(folder: string): Promise<KeptQuery[]> {
  const old = await jsonFile(folder, 'queries', OldQueries).read();
  return old ? old.queries : [];
}

/** Deletes that file, once its reads are kept elsewhere. */
export function dropOldQueries(folder: string): Promise<void> {
  return FileSystem.deleteAsync(`${folder}queries.json`, { idempotent: true });
}
