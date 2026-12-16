import type { KromaClient } from '@kromatv/client';
import type { Activity } from '@kromatv/client/admin';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import { useEffect, useState } from 'react';
import { createEventTap, type EventTap } from '#tv/shared/events/event-tap';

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
const REFETCH_ON = new Set<ServerEvent['type']>([
  'scan.completed',
  'enrich.completed',
  'library.updated',
  'item.updated',
  'show.updated',
]);

type ActivityStep = (a: Activity | null) => Activity;

function activityStep(e: ServerEvent): ActivityStep | null {
  switch (e.type) {
    case 'scan.started':
      return (a) => ({ ...base(a), phase: 'scanning', scanning: true });
    case 'scan.completed':
      return (a) => ({
        ...base(a),
        phase: 'ready',
        scanning: false,
        libraries: e.libraries,
        shows: e.shows,
        items: e.items,
      });
    case 'enrich.progress':
      return (a) => ({ ...base(a), phase: 'enriching', enrichDone: e.done, enrichTotal: e.total });
    case 'enrich.completed':
      return (a) => ({ ...base(a), phase: 'ready', enrichDone: e.resolved, enrichTotal: e.total });
    default:
      return null;
  }
}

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
    let openedBefore = false;
    const refetch = throttle(() => {
      void fetchCatalogue(client, true);
    }, 2500);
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
          refetch.trigger();
        }
        openedBefore = true;
        void client.admin
          .status()
          .then(setActivity)
          .catch(() => undefined);
      },
      onEvent: (e) => {
        tap.heard(e);
        const step = activityStep(e);
        if (step) {
          setActivity(step);
        }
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

  return { activity, events: tap };
}
