import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NotificationSubject } from '@kromatv/client/notifications';
import { describe, expect, it } from 'vitest';
import { SUBJECT_ROUTES, subjectRoute } from '@kromatv/core';

const TREE = fileURLToPath(new URL('../../routeTree.gen.ts', import.meta.url));

const ROUTES = [...readFileSync(TREE, 'utf8').matchAll(/fullPath: '([^']+)'/g)].flatMap(
  ([, path]) => (path === undefined ? [] : [path]),
);

const isCatchAllSegment = (part: string) => part === '$';
const isParamSegment = (part: string) => part.startsWith('$') && !isCatchAllSegment(part);

function isRouted(path: string): boolean {
  const asked = path.split('/');
  return ROUTES.some((template) => {
    const parts = template.replace(/\/$/, '').split('/');
    return (
      parts.length === asked.length &&
      !parts.some(isCatchAllSegment) &&
      parts.every((part, i) => isParamSegment(part) || part === asked[i])
    );
  });
}

const about = (kind: string, id = 'abc'): NotificationSubject => ({ kind, id });

describe('the routes a notification opens', () => {
  it('only ever names a route the router actually has', () => {
    const named = [
      subjectRoute(about('request', 'req-7'), 'request.submitted'),
      ...Object.keys(SUBJECT_ROUTES).map((kind) => subjectRoute(about(kind), 'custom')),
    ].filter((route): route is string => route !== undefined);

    expect(named.filter((route) => !isRouted(route))).toEqual([]);
  });

  it('reads the route tree it checks against', () => {
    expect(ROUTES).toContain('/admin/requests/$id');
  });
});
