import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { epKey, toEpisodeRefs, toggle } from '#web/features/catalog/detail/episode-selection';
import {
  askedEpisodes,
  type FiledRequest,
  type Wish,
  withRequest,
} from '#web/features/catalog/detail/filed-requests';
import { EPISODES_ANCHOR } from '#web/shared/lib/catalog/show-search';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useAuth } from '#web/shared/lib/providers/auth';

export interface TitleRequestState {
  view: TitleView;
  busy: boolean;
  error: string | null;
  selected: Set<string>;
  pendingEps: Set<string>;
  toggleEpisode: (season: number, episode: number) => void;
  requestSelected: () => void;
  requestSeason: (season: number) => void;
  requestAllSeasons: () => void;
  clearSelection: () => void;
  onRequestClick: () => void;
}

function useFiledRequests(initial: TitleView, onFiled: () => void) {
  const t = useT();
  const { client } = useAuth();
  const [filed, setFiled] = useState<readonly FiledRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = filed.reduce(withRequest, initial);

  const ask = (wish: Wish) => {
    if (view.tmdbId === null) {
      return;
    }
    setBusy(true);
    setError(null);
    client.requests
      .create({ kind: view.kind, tmdbId: view.tmdbId, ...wish })
      .then(({ status }) => {
        setFiled((before) => [...before, { ...wish, status }]);
        onFiled();
      })
      .catch((refusal: unknown) => setError(apiErrorText(refusal, t('discover.requestFailed'))))
      .finally(() => setBusy(false));
  };

  return { view, busy, error, pendingEps: askedEpisodes(filed), ask };
}

/** Owns the acquisition-request half of the detail page: `view`, the latest
 * `initial` with the requests filed from this page laid over it, the episode
 * selection, and every button that files a request. */
export function useTitleRequest(initial: TitleView): TitleRequestState {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const clearSelection = () => setSelected(new Set());
  const { ask, ...filed } = useFiledRequests(initial, clearSelection);
  const requestAllSeasons = () => ask({ seasons: null });

  return {
    ...filed,
    selected,
    clearSelection,
    requestAllSeasons,
    toggleEpisode: (season, episode) =>
      setSelected((before) => toggle(before, epKey(season, episode))),
    requestSeason: (season) => ask({ seasons: [season] }),
    requestSelected: () => {
      const episodes = toEpisodeRefs(selected);
      if (episodes.length > 0) {
        ask({ seasons: null, episodes });
      }
    },
    onRequestClick: () => {
      // With no season list there is no section to scroll to and nothing to pick,
      // so the button asks for the whole show rather than doing nothing at all.
      if (filed.view.kind !== 'show' || filed.view.seasons.length === 0) {
        requestAllSeasons();
        return;
      }
      document.getElementById(EPISODES_ANCHOR)?.scrollIntoView({ behavior: 'smooth' });
    },
  };
}
