import * as z from 'zod/mini';
import { openSealed, sealedKeyId } from './envelope';

const KeptKey = z.object({
  id: z.string(),
  key: z.string(),
  server: z.string(),
  endpoint: z.string(),
});
const KeptKeys = z.catch(z.array(KeptKey), []);
export type KeptKey = z.infer<typeof KeptKey>;

/** The keys in a `SealVault`'s text, none when it holds something else. */
export function keptKeys(text: string | null): KeptKey[] {
  if (text === null) {
    return [];
  }
  try {
    return KeptKeys.parse(JSON.parse(text));
  } catch {
    return [];
  }
}

/** The JSON text inside `sealed`, opened with whichever of a `SealVault`'s keys
 * it names, or `null` when none of them opens it. */
export async function openKept(text: string | null, sealed: string): Promise<string | null> {
  const id = sealedKeyId(sealed);
  const key = keptKeys(text).find((kept) => kept.id === id);
  return key ? openSealed(key, sealed) : null;
}
