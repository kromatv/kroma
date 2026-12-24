import type { EntryReads } from '@kromatv/client/modules';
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
  provideShared,
  provideEntryShared,
  readDeclaration,
  importRemote: (entry) => import(/* @vite-ignore */ entry),
};
