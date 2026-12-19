import type { GoogleCastBridge } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { connected } from './bridge-rig.fixture';
import { castLoad } from './fake-sdk.fixture';

describe('commands', () => {
  it('loads the title, then turns its chosen track on', async () => {
    const { fake, bridge } = await connected();
    const load = castLoad({
      textTracks: [
        { id: 1, url: 'https://kroma.example/sub.vtt', name: 'English', language: 'en' },
      ],
      activeTrackIds: [1],
    });

    await bridge.load(load);

    expect(fake.sent.loads[0]?.mediaInfo.contentUrl).toBe(load.url);
    expect(fake.sent.tracks).toEqual([[1]]);
  });

  it('leaves the tracks alone for a load that chose none', async () => {
    const { fake, bridge } = await connected();

    await bridge.load(castLoad());

    expect(fake.sent.tracks).toEqual([]);
  });

  it('rejects a load the TV refused', async () => {
    const { fake, bridge } = await connected();
    fake.replies.loadFails = true;

    await expect(bridge.load(castLoad())).rejects.toThrow('LOAD_FAILED');
  });

  it('stops the TV and forgets the session on end', async () => {
    const { fake, bridge } = await connected();

    await bridge.end();

    expect(fake.sent.ended).toBe(1);
    expect(bridge.snapshot().connected).toBeNull();
  });

  it.each([
    ['play', (bridge: GoogleCastBridge) => bridge.play()],
    ['pause', (bridge: GoogleCastBridge) => bridge.pause()],
  ])('passes %s through to the TV', async (command, send) => {
    const { fake, bridge } = await connected();

    await send(bridge);

    expect(fake.sent.transport).toEqual([command]);
  });

  it('seeks the TV to a position in the media as loaded', async () => {
    const { fake, bridge } = await connected();

    await bridge.seek(95.5);

    expect(fake.sent.seeks).toEqual([95.5]);
  });

  it('switches the tracks the TV shows', async () => {
    const { fake, bridge } = await connected();

    await bridge.setActiveTracks([2, 4]);

    expect(fake.sent.tracks).toEqual([[2, 4]]);
  });
});
