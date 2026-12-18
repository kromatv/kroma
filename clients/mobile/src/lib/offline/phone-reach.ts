import * as Network from 'expo-network';
import { AppState } from 'react-native';
import type { ReachPlatform } from './reach';

/** What a probe needs of a client: the server's health route. */
export interface HealthRoute {
  media: { health(opts: { signal: AbortSignal }): Promise<unknown> };
}

/** Watching `client`'s server from a phone: its health route as the probe, the
 *  radio from expo-network, the foreground from React Native's app state. An
 *  unknown connection counts as one, so the probe decides. */
export function phoneReach(client: HealthRoute): ReachPlatform {
  return {
    probe: (signal) => client.media.health({ signal }),
    connected: () =>
      Network.getNetworkStateAsync().then(
        (state) => state.isConnected !== false,
        () => true,
      ),
    onNetwork(listener) {
      const subscription = Network.addNetworkStateListener((state) =>
        listener(state.isConnected !== false),
      );
      return () => subscription.remove();
    },
    onForeground(listener) {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          listener();
        }
      });
      return () => subscription.remove();
    },
  };
}
