import { type ComponentType, createElement, type ReactElement } from 'react';
import { groupByName, pickLocale } from '#site/lib/content-locale';
import type { Lang } from '#site/lib/i18n';

// Prose, not interface strings, so not in the Paraglide catalogs.

interface LegalModule {
  default: ComponentType;
}

const modules = import.meta.glob<LegalModule>('../../content/legal/*.mdx', { eager: true });
const docs = groupByName(modules);

/** The rendered legal document in a locale: the translation when it exists,
 *  the fallback-locale version otherwise, `null` only when no file for that
 *  name exists at all. */
export function getLegalDoc(name: string, lang: Lang): ReactElement | null {
  const byLang = docs.get(name);
  const doc = byLang ? pickLocale(byLang, lang)?.default : undefined;
  return doc ? createElement(doc) : null;
}
