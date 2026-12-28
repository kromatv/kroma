import { describe, expect, it, vi } from 'vitest';
import { connected, fakeTimers, settled, subscribed } from './bridge-rig.fixture';
import { fakeCastSdk, sdkDevice } from './fake-sdk.fixture';
import { createGoogleCastBridge, SESSION_WAIT_MS } from './google-cast-bridge';

const refuse = () => Promise.reject(new Error('PLAY_SERVICES_MISSING'));

describe('discovery', () => {
  it('reads as no screen in reach before anything subscribes', () => {
    const bridge = createGoogleCastBridge(fakeCastSdk().sdk);

    expect(bridge.snapshot()).toEqual({
      available: false,
      devices: [],
      connected: null,
      media: null,
    });
  });

  it('lists the screens the SDK already knows once something subscribes', async () => {
    const fake = fakeCastSdk();
    fake.replies.devices = [sdkDevice('tv', 'Living room')];

    const { bridge } = await subscribed(fake);

    expect(bridge.snapshot()).toMatchObject({
      available: true,
      devices: [{ id: 'tv', name: 'Living room', model: 'Chromecast' }],
    });
  });

  it('follows the screens the SDK hears come and go', async () => {
    const { fake, bridge } = await subscribed();

    fake.emitDevices([sdkDevice('tv', 'Living room'), sdkDevice('den', 'Den')]);

    expect(bridge.snapshot().devices.map((device) => device.id)).toEqual(['tv', 'den']);
  });

  it('hands out the same snapshot while a report changes nothing', async () => {
    const { fake, bridge, seen } = await subscribed();
    fake.emitDevices([sdkDevice('tv', 'Living room')]);
    const first = bridge.snapshot();

    fake.emitDevices([sdkDevice('tv', 'Living room')]);

    expect(bridge.snapshot()).toBe(first);
    expect(seen).toHaveLength(1);
  });

  it('runs discovery and listens to the SDK only while something subscribes', async () => {
    const fake = fakeCastSdk();
    const bridge = createGoogleCastBridge(fake.sdk);
    const first = bridge.subscribe(() => undefined);
    const second = bridge.subscribe(() => undefined);

    first();
    second();
    await settled();

    expect(fake.sent.discovery).toEqual(['start', 'stop']);
    expect(fake.listening()).toBe(0);
  });

  it('goes on for the others when one leaves twice', async () => {
    const fake = fakeCastSdk();
    const bridge = createGoogleCastBridge(fake.sdk);
    const first = bridge.subscribe(() => undefined);
    bridge.subscribe(() => undefined);

    first();
    first();
    await settled();

    expect(fake.sent.discovery).toEqual(['start']);
    expect(fake.listening()).toBe(3);
  });

  it('still lists the screens it hears when the SDK refuses its first reads', async () => {
    const fake = fakeCastSdk();
    Object.assign(fake.sdk, { startDiscovery: refuse, devices: refuse, sessionDevice: refuse });
    const { bridge } = await subscribed(fake);

    fake.emitDevices([sdkDevice('tv', 'Living room')]);

    expect(bridge.snapshot().devices.map((device) => device.id)).toEqual(['tv']);
  });
});

describe('connect', () => {
  it('opens a session with the device and reports it connected', async () => {
    const { fake, bridge } = await subscribed();
    fake.replies.sessionDevice = sdkDevice('tv', 'Living room');

    const opening = bridge.connect('tv');
    await settled();
    fake.emitSession('started');

    expect(await opening).toBe(true);
    expect(bridge.snapshot().connected).toEqual({
      id: 'tv',
      name: 'Living room',
      model: 'Chromecast',
    });
  });

  it('answers at once for the device already connected', async () => {
    const { fake, bridge } = await connected();

    const opened = await bridge.connect('tv');

    expect(opened).toBe(true);
    expect(fake.sent.sessions).toEqual(['tv']);
  });

  it('resolves false for a device the SDK no longer lists', async () => {
    const { fake, bridge } = await subscribed();
    fake.replies.sessionAsked = false;

    expect(await bridge.connect('gone')).toBe(false);
  });

  it('resolves false when the SDK fails to start the session', async () => {
    const { fake, bridge } = await subscribed();

    const opening = bridge.connect('tv');
    await settled();
    fake.emitSession('startFailed');

    expect(await opening).toBe(false);
  });

  it('gives up on a session that never opens', async () => {
    fakeTimers();
    const { bridge } = await subscribed();

    const opening = bridge.connect('tv');
    await settled();
    vi.advanceTimersByTime(SESSION_WAIT_MS);

    expect(await opening).toBe(false);
  });

  it('opens the SDK chooser when no device is named', async () => {
    const { fake, bridge } = await subscribed();
    fake.replies.sessionDevice = sdkDevice('tv', 'Living room');

    const opening = bridge.connect();
    await settled();
    fake.emitSession('started');

    expect(await opening).toBe(true);
    expect(fake.sent.chooser).toBe(1);
  });

  it('resolves false when the chooser cannot open', async () => {
    const { fake, bridge } = await subscribed();
    fake.replies.chooserShown = false;

    expect(await bridge.connect()).toBe(false);
  });

  it('listens to the SDK while it waits, even with nothing subscribed', async () => {
    const fake = fakeCastSdk();
    fake.replies.sessionDevice = sdkDevice('tv', 'Living room');
    const bridge = createGoogleCastBridge(fake.sdk);

    const opening = bridge.connect('tv');
    await settled();
    fake.emitSession('started');

    expect(await opening).toBe(true);
    expect(fake.listening()).toBe(0);
  });
});
