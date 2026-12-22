import { fetchStats, type Stats } from '#site/lib/stats';
import { useFetched } from '#site/lib/use-fetched.hook';

export type StatsState =
  | { kind: 'loading' }
  | { kind: 'ready'; stats: Stats; fetchedAt: number }
  | { kind: 'failed' };

async function read(signal: AbortSignal) {
  const stats = await fetchStats(signal);
  return { stats, fetchedAt: Math.floor(Date.now() / 1000) };
}

export function useStats(): StatsState {
  const state = useFetched(read);
  return state.kind === 'ready' ? { kind: 'ready', ...state.value } : state;
}
