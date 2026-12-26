import type { StoreModule } from '@kromatv/client/modules';
import { type ModuleWording, moduleWords } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { KnownModule } from '#admin/features/modules/module-relations';
import type { AdminModule } from '#admin/shared/module-api/module-api';

/** The name the server gives the official registry in a catalog row. */
export const OFFICIAL_SOURCE = 'Official';

type Said = Pick<
  AdminModule | StoreModule,
  'name' | 'version' | 'description' | 'tagline' | 'translations'
>;

const present = <T>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

function said<K extends keyof Said>(sources: readonly Said[], key: K) {
  return sources.map((source) => source[key]).find(present);
}

/** What a module says about itself in `locale`: by the manifest the server
 *  holds, then by the catalog row, word by word, and its id for a name when
 *  neither knows it. */
export function wordsOf({ id, installed, entry }: KnownModule, locale: string): ModuleWording {
  const sources = [installed, entry].filter(present);
  const words = moduleWords(
    {
      name: said(sources, 'name') ?? id,
      description: said(sources, 'description') ?? '',
      tagline: said(sources, 'tagline'),
      translations: said(sources, 'translations'),
    },
    locale,
  );
  const listed = entry ? moduleWords(entry, locale).tagline : null;
  return { ...words, tagline: listed ?? words.tagline };
}

/** The registry a module comes from, in the reader's words when it is the
 *  official one. */
export function sourceName(t: (key: MessageKey) => string, source: string): string {
  return source === OFFICIAL_SOURCE ? t('admin.modulesOfficial') : source;
}
