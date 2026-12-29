import { useState } from 'react';

/** A pull to refresh: `ask` reads the screen again. It spins for the person's
 *  own pull, and not for a read the app renews by itself. */
export function usePull(ask: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    void ask().finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
