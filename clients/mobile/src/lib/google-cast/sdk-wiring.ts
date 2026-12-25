import { z } from 'zod';
import { parseDevice, parseDevices, parseMediaStatus } from './media-status';
import type { CastSessionEvent, GoogleCastSdk } from './sdk';
import type { SessionOutcomes } from './session-outcomes';
import type { SnapshotStore } from './snapshot-store';

/** How often the playhead of a playing title is read back from the SDK. */
export const POSITION_POLL_MS = 5000;

interface Wiring {
  sdk: GoogleCastSdk;
  store: SnapshotStore;
  outcomes: SessionOutcomes;
}

function ignore(): void {
  return undefined;
}

async function readSession({ sdk, store }: Wiring): Promise<void> {
  const connected = parseDevice(await sdk.sessionDevice());
  store.write({ connected });
  if (connected) {
    store.write({ media: parseMediaStatus(await sdk.mediaStatus()) });
  }
}

async function readPosition({ sdk, store }: Wiring): Promise<void> {
  if (store.read().media?.state !== 'playing') {
    return;
  }
  const position = z.number().safeParse(await sdk.streamPosition());
  const media = store.read().media;
  if (position.success && media) {
    store.write({ media: { ...media, positionSec: position.data } });
  }
}

async function sessionOpened(wiring: Wiring): Promise<void> {
  await readSession(wiring).catch(ignore);
  wiring.outcomes.settle(true);
}

function onSessionEvent(wiring: Wiring, event: CastSessionEvent): void {
  switch (event) {
    case 'started':
    case 'resumed':
      void sessionOpened(wiring);
      return;
    case 'startFailed':
      wiring.outcomes.settle(false);
      return;
    case 'ended':
      wiring.store.write({ connected: null, media: null });
      return;
    case 'suspended':
      return;
  }
}

/** Starts discovery and follows every report the SDK sends into `store`, until
 *  the returned function is called. */
export function wireSdk(wiring: Wiring): () => void {
  const { sdk, store } = wiring;
  const subscriptions = [
    sdk.onDevices((raw) => store.write({ devices: parseDevices(raw) })),
    sdk.onSession((event) => onSessionEvent(wiring, event)),
    sdk.onMediaStatus((raw) => store.write({ media: parseMediaStatus(raw, store.read().media) })),
  ];
  const poll = setInterval(() => void readPosition(wiring).catch(ignore), POSITION_POLL_MS);
  void sdk.startDiscovery().catch(ignore);
  void sdk.devices().then((raw) => store.write({ devices: parseDevices(raw) }), ignore);
  void readSession(wiring).catch(ignore);

  return () => {
    clearInterval(poll);
    for (const subscription of subscriptions) {
      subscription.remove();
    }
    void sdk.stopDiscovery().catch(ignore);
  };
}
