import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/module-sdk';
import { useRef, useState } from 'react';
import { canSearch, type FreeSearch, type FreeTarget, scopeOf } from './free-search-target';
import type { ManualSearchBody, ManualSearchView } from './schemas';

interface FreeSearchApi {
  search: (body: ManualSearchBody) => Promise<ManualSearchView>;
}

interface Sweep {
  busy: boolean;
  view: ManualSearchView | null;
  error: string | null;
}

const IDLE: Sweep = { busy: false, view: null, error: null };

function useSweep(api: FreeSearchApi) {
  const t = useT();
  const [sweep, setSweep] = useState(IDLE);
  const generation = useRef(0);

  const run = (asked: FreeSearch) => {
    generation.current += 1;
    const mine = generation.current;
    const settle = (answer: Partial<Sweep>) => {
      if (generation.current === mine) {
        setSweep({ ...IDLE, ...answer });
      }
    };
    setSweep({ ...IDLE, busy: true });
    api
      .search({ query: asked.query.trim(), kind: asked.target, ...scopeOf(asked) })
      .then((view) => settle({ view }))
      .catch((e) => settle({ error: apiErrorText(e, t('requests.searchFailed')) }));
  };

  const retire = () => {
    generation.current += 1;
    setSweep(({ busy }) => ({ ...IDLE, busy }));
  };

  return { sweep, run, retire };
}

/** A free search and its last answer. `ready` is false until the form holds
 *  what its target needs, and `run` does nothing before that. */
export interface FreeSearchRunner extends Sweep {
  asked: FreeSearch;
  ready: boolean;
  edit: (fields: Partial<FreeSearch>) => void;
  pickTarget: (target: FreeTarget) => void;
  run: () => void;
}

/** Picking another target retires the answer to the old question, and only the
 *  newest search is ever shown. */
export function useFreeSearch(
  api: FreeSearchApi,
  start: { query: string; target: FreeTarget; season: number | null },
): FreeSearchRunner {
  const { sweep, run, retire } = useSweep(api);
  const [asked, setAsked] = useState<FreeSearch>({
    query: start.query,
    target: start.target,
    season: start.season === null ? '' : String(start.season),
    episode: '',
  });
  const ready = canSearch(asked);
  const edit = (fields: Partial<FreeSearch>) => setAsked((now) => ({ ...now, ...fields }));
  return {
    ...sweep,
    asked,
    ready,
    edit,
    pickTarget: (target: FreeTarget) => {
      edit({ target });
      retire();
    },
    run: () => {
      if (ready) {
        run(asked);
      }
    },
  };
}
