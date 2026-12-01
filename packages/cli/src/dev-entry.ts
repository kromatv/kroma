import type { Server } from './server';

function devEntryUrl(server: Server, id: string): string {
  return `${server.url}/api/admin/modules/${encodeURIComponent(id)}/dev-entry`;
}

/** Asks the server to hand this account's browser the module's frontend from
 *  `entry` rather than from the installed bundle. The server forgets it 30
 *  seconds after the last call, so `kroma dev` repeats it. Resolves `false`
 *  when the server did not take it: one that predates it, a module not
 *  installed yet, or no answer at all. */
export async function registerDevEntry(
  server: Server,
  id: string,
  entry: string,
): Promise<boolean> {
  try {
    const res = await fetch(devEntryUrl(server, id), {
      method: 'PUT',
      headers: { authorization: `Bearer ${server.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ entry }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Hands the module's frontend back to the installed bundle. Best effort: the
 *  server forgets the entry on its own soon after. */
export async function dropDevEntry(server: Server, id: string): Promise<void> {
  try {
    await fetch(devEntryUrl(server, id), {
      method: 'DELETE',
      headers: { authorization: `Bearer ${server.token}` },
    });
  } catch {
    return;
  }
}
