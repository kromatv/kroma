import type { StoreModule } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { readableRange } from '#admin/features/modules/module-refusal';

/** The name the server gives the official registry in a catalog row. */
export const OFFICIAL_SOURCE = 'Official';

type Said = Pick<AdminModule | StoreModule, 'name' | 'version' | 'description' | 'translations'>;

const present = <T,>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

function said<K extends keyof Said>(sources: readonly Said[], key: K) {
  return sources.map((source) => source[key]).find(present);
}

/** How a module is named and described: by the manifest the server holds,
 *  then by the catalog row, word by word, and by its id when neither knows it. */
export function identityOf(
  id: string,
  installed: AdminModule | undefined,
  entry: StoreModule | undefined,
) {
  const sources = [installed, entry].filter(present);
  return {
    name: said(sources, 'name') ?? id,
    version: said(sources, 'version'),
    description: said(sources, 'description') ?? '',
    translations: said(sources, 'translations'),
  };
}

/** The registry a module comes from, in the reader's words when it is the
 *  official one. */
export function sourceName(t: (key: MessageKey) => string, source: string): string {
  return source === OFFICIAL_SOURCE ? t('admin.modulesOfficial') : source;
}

/** What a module's page knows of it: the module the server holds, the
 *  catalog's row, whether that row updates it, and the version it shows. */
export interface ModuleFacts {
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  update: boolean;
  version: string | undefined;
}

function versionValue({ installed, entry, update, version }: ModuleFacts): ReactNode {
  if (!update) {
    return `v${version ?? '?'}`;
  }
  return (
    <>
      v{installed?.version} <Text color="accentText">→ v{entry?.version}</Text>
    </>
  );
}

/** The rows of a module's facts: its version, the registry it comes from and
 *  the versions of what it runs on. */
export function metaRowsFor(
  t: (key: MessageKey) => string,
  facts: ModuleFacts,
): [string, ReactNode][] {
  const { installed, entry } = facts;
  const source: [string, ReactNode][] = entry?.source
    ? [[t('admin.modulesSource'), sourceName(t, entry.source)]]
    : [];
  const engines = Object.entries(entry?.engines ?? installed?.engines ?? {}).map(
    ([engine, range]): [string, ReactNode] => [
      engine === 'server' ? t('admin.modulesMinServer') : engine,
      readableRange(range),
    ],
  );
  return [[t('admin.modulesVersion'), versionValue(facts)], ...source, ...engines];
}
