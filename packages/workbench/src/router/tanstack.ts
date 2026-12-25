// Uses the host's own router, as a second one would write the same history. Needs two routes,
// `/story/$storyId` and `/story/$storyId/$view`, as TanStack has no optional params. From a
// subpath, so a native build never bundles the router.

import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import type { Navigate, WorkbenchLocation, WorkbenchRouter } from './router';
import { parseView, viewPath } from './view';

interface TanstackOptions {
  // Must carry a `$storyId` param.
  storyRoute?: string;
  // Must carry `$storyId` and `$view`.
  viewRoute?: string;
}

// Reads its params loosely, so one adapter serves both routes under any tree.
function tanstackRouter({
  storyRoute = '/story/$storyId',
  viewRoute = '/story/$storyId/$view',
}: TanstackOptions = {}): WorkbenchRouter {
  return function useTanstackRoute() {
    const params = useParams({ strict: false });
    const search = useSearch({ strict: false });
    const navigate = useNavigate();

    const at = useMemo<WorkbenchLocation>(
      () => ({
        story: typeof params.storyId === 'string' ? params.storyId : undefined,
        view: parseView(typeof params.view === 'string' ? params.view : undefined),
        // A flag, not a place, so it stays in the search.
        shot: 'shot' in search,
      }),
      [params, search],
    );

    const go = useCallback<Navigate>(
      (next, options) => {
        // A change of tab does not name the story, so the current one fills the gap.
        const story = next.story ?? at.story;
        if (!story) {
          return;
        }
        const view = viewPath(next.view ?? at.view);
        // `preview` is the absent one, so the shortest address is the usual one.
        void navigate({
          to: view ? viewRoute : storyRoute,
          params: view ? { storyId: story, view } : { storyId: story },
          // Another tab is not a page to press Back out of.
          replace: options?.replace ?? next.story === undefined,
        });
      },
      [navigate, at.story, at.view],
    );

    return [at, go] as const;
  };
}

export type { TanstackOptions };
export { tanstackRouter };
