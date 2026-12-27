import { apiErrorText } from '@kromatv/client';
import type {
  InteractiveSearchView,
  ScoredReleaseView,
  SearchScope,
} from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { useCallback, useRef, useState } from 'react';

export interface SearchState {
  busy: boolean;
  grabbing: boolean;
  view: InteractiveSearchView | null;
  scope: SearchScope | null;
  error: string | null;
  grabbed: { title: string; error: boolean } | null;
}

export interface SearchRunner {
  state: SearchState;
  run: (scope: SearchScope) => void;
  grab: (release: ScoredReleaseView) => void;
  reset: () => void;
}

const IDLE: SearchState = {
  busy: false,
  grabbing: false,
  view: null,
  scope: null,
  error: null,
  grabbed: null,
};

export function useSearchRunner(
  search: (scope: SearchScope) => Promise<InteractiveSearchView>,
  grabOne: (scope: SearchScope, release: ScoredReleaseView) => Promise<unknown>,
): SearchRunner {
  const t = useT();
  const [state, setState] = useState<SearchState>(IDLE);
  const generation = useRef(0);

  const whileCurrent = useCallback(() => {
    const mine = generation.current;
    return (change: Partial<SearchState>) => {
      if (generation.current === mine) {
        setState((s) => ({ ...s, ...change }));
      }
    };
  }, []);

  const run = useCallback(
    (scope: SearchScope) => {
      generation.current += 1;
      const settle = whileCurrent();
      setState({ ...IDLE, busy: true, scope });
      search(scope)
        .then((view) => settle({ busy: false, view }))
        .catch((error: unknown) =>
          settle({ busy: false, error: apiErrorText(error, t('requests.searchFailed')) }),
        );
    },
    [search, t, whileCurrent],
  );

  const grab = useCallback(
    (release: ScoredReleaseView) => {
      const scope = state.scope;
      if (!scope) {
        return;
      }
      const settle = whileCurrent();
      settle({ grabbing: true, grabbed: null });
      grabOne(scope, release)
        .then(() => settle({ grabbing: false, grabbed: { title: release.title, error: false } }))
        .catch((cause: unknown) => {
          const title = apiErrorText(cause, t('requests.actionFailed'));
          settle({ grabbing: false, grabbed: { title, error: true } });
        });
    },
    [grabOne, t, state.scope, whileCurrent],
  );

  const reset = useCallback(() => {
    generation.current += 1;
    setState(IDLE);
  }, []);

  return { state, run, grab, reset };
}
