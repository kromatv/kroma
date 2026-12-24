import type { KromaClient } from '@kromatv/client';
import { reopenOnLostRoute } from '@kromatv/core';
import { type RefObject, useEffect } from 'react';
import type { TvEngine } from '#tv/shared/playback/engine';

interface LostRouteOptions {
  client: KromaClient;
  engineRef: RefObject<TvEngine | null>;
  isActive: boolean;
}

/** Reopens a title where it stands once the address it plays from is lost, on an
 * engine that does not change address by itself. */
export function useLostRoute({ client, engineRef, isActive }: LostRouteOptions): void {
  useEffect(() => {
    if (!isActive) {
      return undefined;
    }
    return reopenOnLostRoute(client.route, {
      follows: () => engineRef.current?.followsRoute?.() === true,
      reopen: () => {
        const engine = engineRef.current;
        engine?.restart(engine.position());
      },
    });
  }, [client, engineRef, isActive]);
}
