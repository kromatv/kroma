import type { EntryReads } from '@kromatv/client/modules';
import { i18n } from '@kromatv/core';
import type { KromaModule } from '@kromatv/module-sdk';
import { readDeclaration } from './read-declaration';
import { provideEntryShared, provideShared } from './shared-scope';

/** The seams a test replaces: how the shared map is built, how an entry is imported. */
export interface RemoteLoaders {
  provideShared: () => Promise<Record<string, unknown>>;
  provideEntryShared: (reads: readonly EntryReads[]) => Promise<Record<string, unknown>>;
  readDeclaration: (url: string) => Promise<EntryReads | null>;
  importRemote: (entry: string) => Promise<{ default?: KromaModule }>;
}

export const DEFAULT_LOADERS: RemoteLoaders = {
  provideShared: i18n.withWords(provideShared),
  provideEntryShared: (reads) => i18n.withWords(() => provideEntryShared(reads))(),
  readDeclaration,
  importRemote: (entry) => import(/* @vite-ignore */ entry),
};
