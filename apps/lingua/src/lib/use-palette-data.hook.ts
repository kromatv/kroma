import { useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { findMessages, getProjectIndex } from '#site/lib/loaders';
import type { IndexedProject, MessageHit } from '#site/lib/views';

const SEARCH_DELAY_MS = 200;
const MIN_LETTERS = 2;

interface Scope {
  project: string;
  locale: string;
}

function askedIn(scope: Scope | null, query: string): Partial<Scope> {
  return scope && query.trim().length >= MIN_LETTERS ? scope : {};
}

/** Every project and its languages, fetched once the command menu opens; empty until they arrive or if they cannot. */
export function useProjectIndex(): IndexedProject[] {
  const [index, setIndex] = useState<IndexedProject[]>([]);
  useEffect(() => {
    let live = true;
    getProjectIndex()
      .then((found) => live && setIndex(found))
      .catch(() => live && setIndex([]));
    return () => {
      live = false;
    };
  }, []);
  return index;
}

/** The language the page behind the command menu is in, whose messages it searches; null outside one. */
export function useMessageScope(): Scope | null {
  const { owner, repo, locale } = useParams({ strict: false });
  return owner && repo && locale ? { project: `${owner}/${repo}`, locale } : null;
}

/** The messages of `scope` that mention `query`, searched a moment after typing stops. */
export function useMessageHits(scope: Scope | null, query: string): MessageHit[] {
  const [hits, setHits] = useState<MessageHit[]>([]);
  const { project, locale } = askedIn(scope, query);
  useEffect(() => {
    if (!project || !locale) {
      return undefined;
    }
    let live = true;
    const timer = setTimeout(() => {
      findMessages({ data: { id: project, locale, query } })
        .then((found) => live && setHits(found))
        .catch(() => live && setHits([]));
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, locale, query]);
  return project ? hits : [];
}
