import type { KromaClient } from '@kromatv/client';
import type { Activity } from '@kromatv/client/admin';
import { KromaEvents } from '@kromatv/client/events';
import { useEffect, useState } from 'react';
import { createEventTap, type EventTap } from '#tv/app/event-tap';

const EMPTY_ACTIVITY: Activity = {
  phase: 'idle',
  scanning: false,
  libraries: 0,
  shows: 0,
  items: 0,
  enrichDone: 0,
  enrichTotal: 0,
  probeDone: 0,
  probeTotal: 0,
  lastScanAt: null,
};
const base = (a: Activity | null): Activity => a ?? EMPTY_ACTIVITY;

/** Holds the server's event stream open while signed in, mapping scan/enrich
 * events onto the reported activity and coalescing catalog changes into a
 * throttled refetch. A stream that opens again after a drop refetches too,
 * since a change made while it was down was never heard. The returned tap
 * reaches that same stream. */
export function useCatalogueSync(
  client: KromaClient | null,
  signedIn: boolean,
  fetchCatalogue: (c: KromaClient, quiet?: boolean) => Promise<void>,
  recheck: () => void,
): { activity: Activity | null; events: EventTap } {
  const [activity, setActivity] = useState<Activity | null>(null);
  const [tap] = useState(createEventTap);

  // Live sync: hold the event stream open and refetch when the catalog changes.
  // A leading+trailing throttle coalesces bursts into at most one refetch/window.
  // Only while signed in the picker keeps the stream (and /api/status) closed.
  useEffect(() => {
    if (!client || !signedIn) {
      return undefined;
    }
    const MIN_MS = 2500;
    let last = 0;
    let openedBefore = false;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      last = Date.now();
      void fetchCatalogue(client, true);
    };
    const trigger = () => {
      const since = Date.now() - last;
      if (since >= MIN_MS) {
        run();
      } else {
        clearTimeout(trailing);
        trailing = setTimeout(run, MIN_MS - since);
      }
    };
    const events = new KromaEvents(client.baseUrl, {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      // The stream open/close is the fastest signal that the server just came
      // back or dropped; nudge the heartbeat to confirm reachability at once
      // rather than waiting for its next tick.
      onClose: () => recheck(),
      onOpen: () => {
        recheck();
        tap.opened();
        if (openedBefore) {
          trigger();
        }
        openedBefore = true;
        void client.admin
          .status()
          .then(setActivity)
          .catch(() => undefined);
      },
      onEvent: (e) => {
        tap.heard(e);
        switch (e.type) {
          case 'scan.started':
            setActivity((a) => ({ ...base(a), phase: 'scanning', scanning: true }));
            break;
          case 'scan.completed':
            setActivity((a) => ({
              ...base(a),
              phase: 'ready',
              scanning: false,
              libraries: e.libraries,
              shows: e.shows,
              items: e.items,
            }));
            trigger();
            break;
          case 'enrich.progress':
            setActivity((a) => ({
              ...base(a),
              phase: 'enriching',
              enrichDone: e.done,
              enrichTotal: e.total,
            }));
            break;
          case 'enrich.completed':
            setActivity((a) => ({
              ...base(a),
              phase: 'ready',
              enrichDone: e.resolved,
              enrichTotal: e.total,
            }));
            trigger();
            break;
          case 'library.updated':
          case 'item.updated':
          case 'show.updated':
            trigger();
            break;
          default:
            break;
        }
      },
    });
    tap.attach(events);
    events.connect();
    return () => {
      clearTimeout(trailing);
      tap.attach(null);
      events.close();
    };
  }, [client, signedIn, fetchCatalogue, recheck, tap]);

  return { activity, events: tap };
}
