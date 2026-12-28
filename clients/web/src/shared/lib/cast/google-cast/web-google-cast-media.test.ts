import type { GoogleCastLoad } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { readCastSdk } from './cast-sdk';
import { FakeMedia, FakeMediaInfo, fakeCastSdk, Named } from './cast-sdk.fixture';
import { createWebGoogleCast } from './web-google-cast';

const REMUX: GoogleCastLoad = {
  itemId: 'it1',
  note: { itemId: 'it1', originSec: 117.5, audioIndex: 1, rung: 0 },
  url: 'https://kroma.example/api/items/it1/hls/aac/120/1/index.m3u8?t=T',
  contentType: 'application/x-mpegURL',
  startSec: 2.5,
  durationSec: 7080,
  title: 'Dune',
  subtitle: null,
  image: null,
};

async function playing() {
  const { page, context } = fakeCastSdk();
  const sdk = readCastSdk(page);
  const bridge = sdk && createWebGoogleCast(sdk);
  if (!bridge) {
    throw new Error('the fake SDK makes a bridge');
  }
  await bridge.connect();
  await bridge.load(REMUX);
  const session = context.session;
  const media = session?.media;
  if (!session || !media) {
    throw new Error('the load started a media session');
  }
  return { bridge, session, media };
}

function lastRequest(calls: unknown[][]): Named {
  const request = calls.at(-1)?.[0];
  if (!(request instanceof Named)) {
    throw new Error('the media was given a request');
  }
  return request;
}

describe('what the TV reports', () => {
  it('says what plays, where, and for how long', async () => {
    const { bridge, media } = await playing();
    media.estimated = 12.4;

    media.report({ playerState: 'PLAYING', currentTime: 12 });

    expect(bridge.snapshot().media).toEqual({
      itemId: 'it1',
      note: REMUX.note,
      state: 'playing',
      idleReason: null,
      positionSec: 12.4,
      durationSec: 7080,
      tracks: [],
      activeTrackIds: [],
    });
  });

  it('counts from the last report when the SDK estimates nothing', async () => {
    const { bridge, media } = await playing();
    media.estimated = 'soon';

    media.report({ playerState: 'PAUSED', currentTime: 40 });

    expect(bridge.snapshot().media).toMatchObject({ state: 'paused', positionSec: 40 });
  });

  it('names the title of a URL it loaded when the TV does not echo the load', async () => {
    const { bridge, media } = await playing();
    Reflect.deleteProperty(media.media, 'customData');

    media.report({ playerState: 'PLAYING' });

    expect(bridge.snapshot().media).toMatchObject({ itemId: 'it1', durationSec: 7080 });
  });

  it('names no title for media another sender loaded', async () => {
    const { bridge, session } = await playing();
    const theirs = new FakeMediaInfo('https://elsewhere.test/film.mp4', 'video/mp4');
    Object.assign(theirs, { customData: null, duration: 90 });

    session.start(new FakeMedia(theirs));

    expect(bridge.snapshot().media).toMatchObject({
      itemId: null,
      state: 'buffering',
      durationSec: 90,
    });
  });

  it('names no title for a player that holds no media', async () => {
    const { bridge, media } = await playing();
    Object.assign(media, { media: null });

    media.report({ playerState: 'BUFFERING' });

    expect(bridge.snapshot().media).toMatchObject({
      itemId: null,
      note: null,
      state: 'buffering',
      durationSec: null,
      tracks: [],
    });
  });

  it('ignores a media event that is not shaped as documented', async () => {
    const { bridge, session } = await playing();
    const before = bridge.snapshot();

    for (const handler of session.handlers) {
      handler({ mediaSession: 'nothing' });
    }

    expect(bridge.snapshot()).toBe(before);
  });

  it('says nothing plays when what the TV holds is not shaped as documented', async () => {
    const { bridge, media } = await playing();
    Object.assign(media, { playerState: 3 });

    media.report({});

    expect(bridge.snapshot().media).toBeNull();
  });

  it('reads the tracks the TV holds and the ones it shows', async () => {
    const { bridge, media } = await playing();
    media.media.tracks = [
      { trackId: 1, type: 'TEXT', name: 'English', language: 'en' },
      { trackId: 2, type: 'AUDIO', name: null, language: 'fr' },
      { trackId: 3, type: 'VIDEO' },
    ];
    media.activeTrackIds = [1];

    media.report({ playerState: 'PLAYING' });

    expect(bridge.snapshot().media?.tracks).toEqual([
      { id: 1, kind: 'text', name: 'English', language: 'en' },
      { id: 2, kind: 'audio', name: null, language: 'fr' },
      { id: 3, kind: 'video', name: null, language: null },
    ]);
    expect(bridge.snapshot().media?.activeTrackIds).toEqual([1]);
  });

  it.each([
    ['FINISHED', 'finished'],
    ['ERROR', 'error'],
    ['CANCELLED', 'cancelled'],
    ['INTERRUPTED', 'interrupted'],
    ['SOMETHING_NEW', null],
    [null, null],
  ])('says the player went idle as %s', async (sdkReason, reason) => {
    const { bridge, media } = await playing();

    media.report({ playerState: 'IDLE', idleReason: sdkReason });

    expect(bridge.snapshot().media).toMatchObject({ state: 'idle', idleReason: reason });
  });

  it('gives no idle reason while the player is not idle', async () => {
    const { bridge, media } = await playing();

    media.report({ playerState: 'PLAYING', idleReason: 'FINISHED' });

    expect(bridge.snapshot().media?.idleReason).toBeNull();
  });

  it('says the last thing a media session said before it let it go', async () => {
    const { bridge, media } = await playing();
    const heard: (string | null | undefined)[] = [];
    bridge.subscribe(() => heard.push(bridge.snapshot().media?.idleReason));

    Object.assign(media, { playerState: 'IDLE', idleReason: 'FINISHED' });
    media.close();

    expect(heard).toEqual(['finished', undefined]);
    expect(media.listeners.size).toBe(0);
  });
});

describe('the orders it gives the TV', () => {
  it('plays and pauses through the requests the SDK documents', async () => {
    const { bridge, media } = await playing();

    await bridge.play();
    await bridge.pause();

    expect(media.play).toHaveBeenCalledOnce();
    expect(media.pause).toHaveBeenCalledOnce();
    expect(lastRequest(media.play.mock.calls)).toBeInstanceOf(Named);
  });

  it('shows the text tracks it is asked to, and none for an empty list', async () => {
    const { bridge, media } = await playing();

    await bridge.setActiveTracks([1]);
    await bridge.setActiveTracks([]);

    expect(media.editTracksInfo.mock.calls.map((call) => call[0])).toMatchObject([
      { args: [[1]] },
      { args: [[]] },
    ]);
  });

  it('refuses an order the TV refused', async () => {
    const { bridge, media } = await playing();
    media.refuse.orders = true;

    await expect(bridge.pause()).rejects.toThrow();
  });

  it('refuses an order while nothing plays', async () => {
    const { bridge, media } = await playing();
    media.close();

    await expect(bridge.play()).rejects.toThrow();
  });
});
