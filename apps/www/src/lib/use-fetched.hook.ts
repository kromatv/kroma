import { useEffect, useState } from 'react';

export type Fetched<T> = { kind: 'loading' } | { kind: 'ready'; value: T } | { kind: 'failed' };

/** What `read` answers, read in the browser once the page is on screen: the site is prerendered, so
 *  the build would bake in an answer that is wrong by the time anyone sees it. `read` has to keep
 *  its identity between renders. */
export function useFetched<T>(read: (signal: AbortSignal) => Promise<T>): Fetched<T> {
  const [state, setState] = useState<Fetched<T>>({ kind: 'loading' });

  useEffect(() => {
    const abort = new AbortController();
    read(abort.signal)
      .then((value) => setState({ kind: 'ready', value }))
      .catch(() => {
        if (!abort.signal.aborted) {
          setState({ kind: 'failed' });
        }
      });
    return () => abort.abort();
  }, [read]);

  return state;
}
