import type { EntryReads, ModuleInfo } from '@kromatv/client/modules';
import { remoteEntryUrl, remoteSharedUrl } from '@kromatv/module-sdk';
import { apiBase } from '#web/shared/lib/connection/api';

export type RemoteSpec = { id: string; entry: string; dev?: true } & (
  | { listed: true; reads: EntryReads | null }
  | { listed: false; declaration: string }
);

function shippedRemote({ id, frontend, feRemote }: ModuleInfo, base: string): RemoteSpec | null {
  if (frontend) {
    const entry = remoteEntryUrl(base, id, frontend.revision);
    return { id, entry, listed: true, reads: frontend.shared ?? null };
  }
  if (!feRemote) {
    return null;
  }
  const declaration = remoteSharedUrl(base, id);
  return { id, entry: remoteEntryUrl(base, id), listed: false, declaration };
}

function remoteOf(module: ModuleInfo, base: string): RemoteSpec | null {
  if (module.enabled === false) {
    return null;
  }
  if (module.devEntry) {
    return { id: module.id, entry: module.devEntry, listed: true, reads: null, dev: true };
  }
  return shippedRemote(module, base);
}

/** The frontends the enabled modules of `listed` ship. */
export function remotesOf(listed: readonly ModuleInfo[]): RemoteSpec[] {
  const base = apiBase();
  return listed.map((module) => remoteOf(module, base)).filter((spec) => spec !== null);
}
