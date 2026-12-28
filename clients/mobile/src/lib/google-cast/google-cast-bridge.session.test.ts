import { describe, expect, it, vi } from 'vitest';
import { connected, fakeTimers, settled, subscribed } from './bridge-rig.fixture';
import { fakeCastSdk, sdkDevice, sdkStatus } from './fake-sdk.fixture';
import { POSITION_POLL_MS } from './sdk-wiring';

describe('session', () => {
  it('picks up a session already open when it starts listening', async () => {
    const fake = fakeCastSdk();
    fake.replies.sessionDevice = sdkDevice('tv', 'Living room');
    fake.replies.mediaStatus = sdkStatus('playing', 42);

    const { bridge } = await subscribed(fake);

    expect(bridge.snapshot()).toMatchObject({
      available: true,
      connected: { id: 'tv' },
      media: { itemId: 'item-1', state: 'playing', positionSec: 42 },
    });
  });

  it('keeps the session while the SDK suspends it in the background', async () => {
    const { fake, bridge } = await connected();

    fake.emitSession('suspended');

    expect(bridge.snapshot().connected?.id).toBe('tv');
  });

  it('reads the session and its media back when the SDK resumes it', async () => {
    const { fake, bridge } = await subscribed();
    fake.replies.sessionDevice = sdkDevice('tv', 'Living room');
    fake.replies.mediaStatus = sdkStatus('paused', 300);

    fake.emitSession('resumed');
    await settled();

    expect(bridge.snapshot()).toMatchObject({
      connected: { id: 'tv' },
      media: { state: 'paused' },
    });
  });

  it('forgets the session and its media when the SDK ends it', async () => {
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('playing', 10));

    fake.emitSession('ended');

    expect(bridge.snapshot()).toMatchObject({ available: false, connected: null, media: null });
  });
});

describe('media', () => {
  it('still knows the title when a later report leaves it out', async () => {
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('idle', 0));

    fake.emitMediaStatus({ playerState: 'idle', idleReason: 'error', streamPosition: 0 });

    expect(bridge.snapshot().media).toMatchObject({ itemId: 'item-1', idleReason: 'error' });
  });

  it('follows the media status the TV reports', async () => {
    const { fake, bridge } = await connected();

    fake.emitMediaStatus(sdkStatus('paused', 30));

    expect(bridge.snapshot().media).toMatchObject({ state: 'paused', positionSec: 30 });
  });

  it('reads the playhead back while a title plays', async () => {
    fakeTimers();
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('playing', 10));
    fake.replies.streamPosition = 15;

    vi.advanceTimersByTime(POSITION_POLL_MS);
    await settled();

    expect(bridge.snapshot().media?.positionSec).toBe(15);
  });

  it('leaves the playhead where it was when the SDK cannot tell where it is', async () => {
    fakeTimers();
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('playing', 10));

    vi.advanceTimersByTime(POSITION_POLL_MS);
    await settled();

    expect(bridge.snapshot().media?.positionSec).toBe(10);
  });

  it('brings no title back when the session ended while its playhead was read', async () => {
    fakeTimers();
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('playing', 10));
    fake.replies.streamPosition = 15;

    vi.advanceTimersByTime(POSITION_POLL_MS);
    fake.emitSession('ended');
    await settled();

    expect(bridge.snapshot()).toMatchObject({ connected: null, media: null });
  });

  it('leaves the playhead of a paused title where the TV put it', async () => {
    fakeTimers();
    const { fake, bridge } = await connected();
    fake.emitMediaStatus(sdkStatus('paused', 30));
    fake.replies.streamPosition = 99;

    vi.advanceTimersByTime(POSITION_POLL_MS);
    await settled();

    expect(bridge.snapshot().media?.positionSec).toBe(30);
  });
});
