import type { KromaClient } from '@kromatv/client';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import { useEffect, useState } from 'react';
import { createEventTap, type EventTap } from '#tv/shared/events/event-tap';

const REFETCH_ON = new Set<ServerEvent['type']>([
  'scan.completed',
  'enrich.completed',
  'library.updated',
  'item.updated',
  'show.updated',
]);

interface Throttle {
  trigger: () => void;
  cancel: () => void;
}

function throttle(run: () => void, minMs: number): Throttle {
  let last = 0;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    last = Date.now();
    run();
  };
  return {
    trigger: () => {
      const since = Date.now() - last;
      if (since >= minMs) {
        fire();
      } else {
        clearTimeout(trailing);
        trailing = setTimeout(fire, minMs - since);
      }
    },
    cancel: () => clearTimeout(trailing),
  };
}

/** Holds the server's event stream open while signed in, coalescing catalog
 * changes into a throttled refetch. A stream that opens again after a drop refetches too,
 * since a change made while it was down was never heard. The returned tap
 * reaches that same stream. */
export function useCatalogueSync(
  client: KromaClient | null,
  signedIn: boolean,
  fetchCatalogue: (c: KromaClient, quiet?: boolean) => Promise<void>,
  recheck: () => void,
): EventTap {
  const [tap] = useState(createEventTap);

  // At most one refetch a window. Only while signed in: the profile picker keeps the stream
  // closed.
  useEffect(() => {
    if (!client || !signedIn) {
      return undefined;
    }
    let openedBefore = false;
    const refetch = throttle(() => {
      void fetchCatalogue(client, true);
    }, 2500);
    const events = new KromaEvents(client.baseUrl, {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      // The stream is the first to know that the server came back or dropped.
      onClose: () => recheck(),
      onOpen: () => {
        recheck();
        tap.opened();
        if (openedBefore) {
          refetch.trigger();
        }
        openedBefore = true;
      },
      onEvent: (e) => {
        tap.heard(e);
        if (REFETCH_ON.has(e.type)) {
          refetch.trigger();
        }
      },
    });
    tap.attach(events);
    events.connect();
    return () => {
      refetch.cancel();
      tap.attach(null);
      events.close();
    };
  }, [client, signedIn, fetchCatalogue, recheck, tap]);

  return tap;
}
