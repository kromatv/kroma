import { z } from 'zod';
import { readRaw, readStoredList, writeStored } from '../../core/session';
import { normalizeServerUrl } from './server-url';
import { type Backend, forgetAccounts, serverOf } from './stored-session';

const SERVERS_KEY = 'kroma.servers';

const StoredServer = z.object({
  url: z.string().nonempty(),
  name: z.string().nullish(),
  lastUsedAt: z.number().optional(),
});

/** A KROMA server the TV remembers, so it can hold profiles from several at once
 * and order the picker by most-recently-used. The stored row's gaps are filled
 * in on the way out, so a reader never has to. */
export const SavedServer = StoredServer.extend({
  name: z.string().nullable(),
  lastUsedAt: z.number(),
});
export type SavedServer = z.infer<typeof SavedServer>;

/** What names a server to save; what is left out keeps what was saved before. */
export interface ServerToSave {
  url: string;
  name?: string | null;
  lastUsedAt?: number;
}

/** Whether a list of servers was ever saved here, readable or not. */
export function hasSavedServers(backend: Backend): boolean {
  return Boolean(readRaw(SERVERS_KEY, backend));
}

/** Saved KROMA servers, most-recently-used first. */
export function readServers(backend: Backend): SavedServer[] {
  return readStoredList(SERVERS_KEY, StoredServer, backend)
    .map(({ url, name = null, lastUsedAt = 0 }) => ({
      url: normalizeServerUrl(url),
      name,
      lastUsedAt,
    }))
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

/** Adds or updates a saved server (idempotent on the normalized URL). */
export function writeServer(server: ServerToSave, backend: Backend): SavedServer[] {
  const url = normalizeServerUrl(server.url);
  const servers = readServers(backend);
  const known = servers.find((saved) => saved.url === url) ?? {
    name: null,
    lastUsedAt: Date.now(),
  };
  const saved = {
    url,
    name: server.name ?? known.name,
    lastUsedAt: server.lastUsedAt ?? known.lastUsedAt,
  };
  const list = [saved, ...servers.filter((other) => other.url !== url)];
  writeStored(SERVERS_KEY, list, backend);
  return list;
}

/** Drops a saved server and every remembered account on it, the active session
 * included. */
export function dropServer(url: string, backend: Backend): void {
  const dropped = normalizeServerUrl(url);
  writeStored(
    SERVERS_KEY,
    readServers(backend).filter((server) => server.url !== dropped),
    backend,
  );
  forgetAccounts((account) => serverOf(account) === dropped, backend);
}
