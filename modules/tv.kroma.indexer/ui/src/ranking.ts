import { useState } from 'react';
import type { IndexerView } from './api.gen';
import { parseCats } from './parse-cats';

/** The categories and the priority of an indexer, as their fields hold them. */
export type Ranking = Readonly<{ cats: string; priority: string }>;

/** What an indexer's fields start from: its categories, comma-separated, and its priority. */
export function rankingFrom(indexer: IndexerView): Ranking {
  return { cats: indexer.categories.join(', '), priority: String(indexer.priority) };
}

/** The two fields' state, in the props `CategoriesAndPriority` takes. */
export function useRanking(start: Ranking) {
  const [cats, setCats] = useState(start.cats);
  const [priority, setPriority] = useState(start.priority);
  return { cats, onCatsChange: setCats, priority, onPriorityChange: setPriority };
}

/** What the two fields save as. A priority that is not an integer saves as 0. */
export function rankingOf(ranking: Ranking) {
  return {
    categories: parseCats(ranking.cats),
    priority: Number.parseInt(ranking.priority, 10) || 0,
  };
}
