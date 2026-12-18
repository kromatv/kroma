import type { GoogleCastBridge, GoogleCastSnapshot } from '@kromatv/core';
import { vi } from 'vitest';
import { type FakeCastSdk, fakeCastSdk, sdkDevice } from './fake-sdk.fixture';
import { createGoogleCastBridge } from './google-cast-bridge';

/** A bridge over a fake SDK, with every snapshot its subscriber was told about. */
export interface BridgeRig {
  fake: FakeCastSdk;
  bridge: GoogleCastBridge;
  seen: GoogleCastSnapshot[];
  unsubscribe: () => void;
}

/** Resolves once every pending promise callback has run. */
export function settled(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Fakes the timers the bridge uses, leaving `setImmediate` real for {@link settled}. */
export function fakeTimers(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
}

/** A bridge with one subscriber, once its first reads of the SDK have landed. */
export async function subscribed(fake: FakeCastSdk = fakeCastSdk()): Promise<BridgeRig> {
  const bridge = createGoogleCastBridge(fake.sdk);
  const seen: GoogleCastSnapshot[] = [];
  const unsubscribe = bridge.subscribe(() => seen.push(bridge.snapshot()));
  await settled();
  return { fake, bridge, seen, unsubscribe };
}

/** A subscribed bridge with an open session on the device `tv`. */
export async function connected(fake: FakeCastSdk = fakeCastSdk()): Promise<BridgeRig> {
  const rig = await subscribed(fake);
  fake.replies.sessionDevice = sdkDevice('tv', 'Living room');
  const opening = rig.bridge.connect('tv');
  await settled();
  fake.emitSession('started');
  await opening;
  return rig;
}
