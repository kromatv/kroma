import { webWindow } from '@kromatv/ui/kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { merge, type WorkbenchLocation } from './location';
import { locationInPath, pathAt } from './path';
import { locationInQuery, queryAt } from './query';

// `replace` defaults to true, so Back does not walk through the tabs.
type Navigate = (next: WorkbenchLocation, options?: { replace?: boolean }) => void;

// A hook, so a host that navigates can render the workbench again.
type WorkbenchRouter = () => readonly [WorkbenchLocation, Navigate];

// Never touches the address bar: for a mount inside a host's router, for native, and for tests.
function memoryRouter(start: WorkbenchLocation = {}): WorkbenchRouter {
  return function useMemoryRoute() {
    const [at, setAt] = useState(start);
    const go = useCallback<Navigate>((next) => setAt((prev) => merge(prev, next)), []);
    return [at, go] as const;
  };
}

// `?story=&view=` on whatever path the host sits at. In memory off the web.
function searchParamsRouter(): WorkbenchRouter {
  return function useSearchParamsRoute() {
    // Read once: only the workbench writes these params.
    const [at, setAt] = useState(readQuery);
    const go = useCallback<Navigate>((next) => {
      setAt((prev) => merge(prev, next));
      writeQuery(next);
    }, []);
    return [at, go] as const;
  };
}

// Real paths (`/story/button/matrix`) under `base`. The server must answer index.html for an
// unknown path; an app loaded from files wants `searchParamsRouter`.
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
    // A ref: React runs an updater twice in StrictMode, and each story was pushed twice.
    const atRef = useRef(at);
    atRef.current = at;
    const go = useCallback<Navigate>((next, options) => {
      const merged = merge(atRef.current, next);
      // A new story is a page; another view of it is not.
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
