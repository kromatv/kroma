import { EntryReads } from '@kromatv/client/modules';

const MAX_DECLARATION_BYTES = 64 * 1024;

function parseDeclaration(text: string): EntryReads | null {
  if (text.length > MAX_DECLARATION_BYTES) {
    return null;
  }
  return EntryReads.safeParse(JSON.parse(text)).data ?? null;
}

/** What a module's build declared its entry reads (`REMOTE_SHARED` at `url`),
 *  for a server whose module list does not carry it. `null` when there is no
 *  usable declaration: absent, too large, not JSON, or not the expected shape. */
export async function readDeclaration(url: string): Promise<EntryReads | null> {
  try {
    const res = await fetch(url);
    return res.ok ? parseDeclaration(await res.text()) : null;
  } catch {
    return null;
  }
}
