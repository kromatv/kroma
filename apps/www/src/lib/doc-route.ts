import { notFound } from '@tanstack/react-router';
import { getDoc } from '#site/lib/doc-pages';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';

/** What a guide's route loads: everything about the guide but its body. */
export function loadGuide(slug: string) {
  const doc = getDoc(slug, getLocale());
  if (!doc) {
    throw notFound();
  }
  const { Component: _Component, ...meta } = doc;
  return { meta };
}

/** The head of a guide's page, from what its route loaded. */
export function guideHead(loaded: ReturnType<typeof loadGuide> | undefined) {
  if (!loaded) {
    return {};
  }
  const { slug, title, description, path, markdown } = loaded.meta;
  const type = slug === 'index' ? 'website' : 'article';
  return seo({ lang: getLocale(), title, description, path, card: 'docs', markdown, type });
}
