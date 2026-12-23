// The routing port the workbench shell navigates through, and the adapters that
// implement it without a router dependency.

import { webWindow } from '@kromatv/ui/kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { merge, type WorkbenchLocation } from './location';
import { locationInPath, pathAt } from './path';
import { locationInQuery, queryAt } from './query';

// `replace` defaults to true: a tab change is not a page to press Back out of.
type Navigate = (next: WorkbenchLocation, options?: { replace?: boolean }) => void;

// A hook rather than a function, so a host that navigates from outside can re-render the
// workbench.
type WorkbenchRouter = () => readonly [WorkbenchLocation, Navigate];

// Routing that stays in memory, never reading or writing an address bar: the adapter for a
// mount nested in a host router, for native, and for tests.
function memoryRouter(start: WorkbenchLocation = {}): WorkbenchRouter {
  return function useMemoryRoute() {
    const [at, setAt] = useState(start);
    const go = useCallback<Navigate>((next) => setAt((prev) => merge(prev, next)), []);
    return [at, go] as const;
  };
}

// The `?story=&view=` contract, on whatever path the host already sits at. The path is never
// touched, so a TV shell can keep its own routing and open the workbench over the top of it;
// off the web it degrades to memory.
function searchParamsRouter(): WorkbenchRouter {
  return function useSearchParamsRoute() {
    // Read once: the workbench is the only writer of these params and writes with
    // `replaceState`, which fires no event, so there is nothing to subscribe to.
    const [at, setAt] = useState(readQuery);
    const go = useCallback<Navigate>((next) => {
      setAt((prev) => merge(prev, next));
      writeQuery(next);
    }, []);
    return [at, go] as const;
  };
}

// Real paths (`/story/button/matrix`) on the History API alone, mounted at `base`. Needs a
// server that falls back to index.html for unknown paths; a TV app loaded from the filesystem
// wants `searchParamsRouter` instead.
function pathRouter({ base = '/' }: { base?: string } = {}): WorkbenchRouter {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return function usePathRoute() {
    const [at, setAt] = useState(() => readPath(prefix));
    useEffect(() => {
      const win = webWindow();
      if (!win) {
        return undefined;
      }
      const onPop = () => setAt(readPath(prefix));
      win.addEventListener('popstate', onPop);
      return () => win.removeEventListener('popstate', onPop);
    }, []);
    // A ref rather than the updater's `prev`: writing history is a side effect and
    // React re-invokes updaters (StrictMode), which pushed every story twice.
    const atRef = useRef(at);
    atRef.current = at;
    const go = useCallback<Navigate>((next, options) => {
      const merged = merge(atRef.current, next);
      // A new story is a page; a new view of the same one is not, and neither is
      // re-selecting the story already open.
      const sameStory = next.story === undefined || next.story === atRef.current.story;
      const replace = options?.replace ?? sameStory;
      writePath(prefix, merged, { replace });
      setAt(merged);
    }, []);
    return [at, go] as const;
  };
}

function readPath(prefix: string): WorkbenchLocation {
  const win = webWindow();
  return win ? locationInPath(prefix, win.location) : {};
}

function writePath(prefix: string, at: WorkbenchLocation, how: { replace: boolean }): void {
  const win = webWindow();
  if (!win?.history) {
    return;
  }
  const url = pathAt(prefix, at, win.location.search);
  if (url === null) {
    return;
  }
  if (how.replace) {
    win.history.replaceState(null, '', url);
  } else {
    win.history.pushState(null, '', url);
  }
}

function readQuery(): WorkbenchLocation {
  const win = webWindow();
  return win ? locationInQuery(win.location.search) : {};
}

function writeQuery(next: WorkbenchLocation): void {
  const win = webWindow();
  if (!win?.history) {
    return;
  }
  const { pathname, search } = win.location;
  win.history.replaceState(null, '', `${pathname}${queryAt(next, search)}`);
}

export type { WorkbenchLocation } from './location';
export type { View } from './view';
export type { Navigate, WorkbenchRouter };
export { memoryRouter, pathRouter, searchParamsRouter };
