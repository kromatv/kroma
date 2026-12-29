import type { PublicUser } from '@kromatv/client/accounts';
import type { DiscoveredServer } from '@kromatv/core';
import type { MobileAccount, ServerEntry } from '#mobile/lib/storage';
import type { ServerProbe } from '#mobile/lib/use-server-probes.hook';
import type { SavedServerRow } from './saved-servers.component';
import type { FoundServerRow } from './server-picker.component';
import { hostOf } from './sign-in-hooks';

export type Probes = Partial<Record<string, ServerProbe>>;

/** What the phone remembers of its servers, and the one in use. */
export interface KnownServers {
  servers: readonly ServerEntry[];
  accounts: readonly MobileAccount[];
  serverUrl: string | null;
}

/** Every server the sign-in screen may show, each once, in an order that does
 *  not move with the one last used. */
export function serversToProbe({ servers, accounts, serverUrl }: KnownServers): string[] {
  const urls = [...accounts.map((a) => a.serverUrl), ...servers.map((s) => s.url)];
  const every = new Set(serverUrl ? [...urls, serverUrl] : urls);
  return [...every].sort((a, b) => a.localeCompare(b));
}

/** The name a server gives itself, else the one saved for it, else its host. */
export function serverName(url: string, probes: Probes, servers: readonly ServerEntry[]): string {
  return probes[url]?.name ?? servers.find((s) => s.url === url)?.name ?? hostOf(url);
}

/** Whether the remembered profiles live on more than one server. */
export function onSeveralServers(accounts: readonly MobileAccount[]): boolean {
  return accounts.some((account) => account.serverUrl !== accounts[0]?.serverUrl);
}

export function savedRows(servers: readonly ServerEntry[], probes: Probes): SavedServerRow[] {
  return servers.map(({ url }) => ({
    url,
    name: serverName(url, probes, servers),
    host: hostOf(url),
    offline: probes[url]?.online === false,
  }));
}

/** The servers found on the network that are not saved yet. */
export function foundRows(
  found: readonly DiscoveredServer[],
  servers: readonly ServerEntry[],
): FoundServerRow[] {
  const saved = new Set(servers.map((s) => s.url));
  return found
    .filter(({ url }) => !saved.has(url))
    .map(({ url, name }) => ({ url, name: name ?? null, host: hostOf(url) }));
}

/** `account` with a PIN or without one as its server says now, when the server in
 *  use is its own and lists its profiles. */
export function asRosterSays(
  account: MobileAccount,
  roster: readonly PublicUser[],
  serverUrl: string | null,
): MobileAccount {
  const isHere = account.serverUrl === serverUrl;
  const listed = isHere && roster.find(({ id }) => id === account.user.id);
  return listed ? { ...account, user: { ...account.user, hasPin: listed.hasPin } } : account;
}

/** The profiles of the server in use that the phone does not remember. */
export function strangersIn(
  roster: readonly PublicUser[],
  { accounts, serverUrl }: Pick<KnownServers, 'accounts' | 'serverUrl'>,
): PublicUser[] {
  const remembered = new Set<string>(
    accounts.filter((a) => a.serverUrl === serverUrl).map((a) => a.user.id),
  );
  return roster.filter((profile) => !remembered.has(profile.id));
}
