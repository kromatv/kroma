import type { GoogleCastBridge, GoogleCastLoad } from '@kromatv/core';
import { loadRequestFor } from './load-request';
import type { GoogleCastSdk } from './sdk';
import { wireSdk } from './sdk-wiring';
import { createSessionOutcomes, type SessionOutcomes } from './session-outcomes';
import { createSnapshotStore, type SnapshotStore } from './snapshot-store';

/** How long a session may take to open before `connect` gives up on it. */
export const SESSION_WAIT_MS = 30_000;

interface Parts {
  sdk: GoogleCastSdk;
  store: SnapshotStore;
  outcomes: SessionOutcomes;
  hold: () => () => void;
}

function refCounted(start: () => () => void): () => () => void {
  let holders = 0;
  let stop: (() => void) | null = null;
  return () => {
    holders += 1;
    if (holders === 1) {
      stop = start();
    }
    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      holders -= 1;
      if (holders === 0) {
        stop?.();
        stop = null;
      }
    };
  };
}

function ask(sdk: GoogleCastSdk, deviceId: string | undefined): Promise<boolean> {
  return deviceId === undefined ? sdk.showChooser() : sdk.startSession(deviceId);
}

async function connect(parts: Parts, deviceId: string | undefined): Promise<boolean> {
  const { sdk, store, outcomes } = parts;
  if (deviceId !== undefined && store.read().connected?.id === deviceId) {
    return true;
  }
  const release = parts.hold();
  const session = outcomes.wait(SESSION_WAIT_MS);
  const asked = await ask(sdk, deviceId).catch(() => false);
  if (!asked) {
    session.cancel();
  }
  const opened = await session.opened;
  release();
  return opened;
}

async function load(sdk: GoogleCastSdk, request: GoogleCastLoad): Promise<void> {
  await sdk.load(loadRequestFor(request));
  if (request.activeTrackIds.length > 0) {
    await sdk.setActiveTracks(request.activeTrackIds);
  }
}

/** A `GoogleCastBridge` over the phone's Cast SDK. It listens to the SDK and
 *  runs discovery only while something subscribes or a `connect` is waiting. */
export function createGoogleCastBridge(sdk: GoogleCastSdk): GoogleCastBridge {
  const store = createSnapshotStore();
  const outcomes = createSessionOutcomes();
  const hold = refCounted(() => wireSdk({ sdk, store, outcomes }));
  const parts: Parts = { sdk, store, outcomes, hold };

  return {
    snapshot: () => store.read(),
    subscribe(listener) {
      const unlisten = store.listen(listener);
      const release = hold();
      return () => {
        unlisten();
        release();
      };
    },
    connect: (deviceId) => connect(parts, deviceId),
    async end() {
      await sdk.endSession();
      store.write({ connected: null, media: null });
    },
    load: (request) => load(sdk, request),
    play: () => sdk.play(),
    pause: () => sdk.pause(),
    seek: (positionSec) => sdk.seek(positionSec),
    setActiveTracks: (ids) => sdk.setActiveTracks(ids),
  };
}
