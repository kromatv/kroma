import * as Network from 'expo-network';
import { useCallback, useEffect, useState } from 'react';

const FIRST_DELAY_MS = 5000;
const LONGEST_DELAY_MS = 60_000;

const delayMs = (attempt: number) =>
  Math.min(FIRST_DELAY_MS * 2 ** Math.max(0, attempt - 1), LONGEST_DELAY_MS);

/** Calls `again` as soon as the network is back, and after a delay that grows
 * with the `attempt` given to the function it returns. */
export function useRetry(again: () => void): (attempt: number) => void {
  const [timers] = useState(() => new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => () => timers.forEach((timer) => clearTimeout(timer)), [timers]);

  useEffect(() => {
    const subscription = Network.addNetworkStateListener(({ isConnected }) => {
      if (isConnected) {
        again();
      }
    });
    return () => subscription.remove();
  }, [again]);

  return useCallback(
    (attempt: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        again();
      }, delayMs(attempt));
      timers.add(timer);
    },
    [timers, again],
  );
}
