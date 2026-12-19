import type { GoogleCastLoad } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { readCastSdk } from './cast-sdk';
import { FakeMedia, FakeMediaInfo, fakeCastSdk, Named } from './cast-sdk.fixture';
import { createWebGoogleCast } from './web-google-cast';

const REMUX: GoogleCastLoad = {
  itemId: 'it1',
  url: 'https://kroma.example/api/items/it1/hls/aac/120/1/index.m3u8?t=T',
  contentType: 'application/x-mpegURL',
  hls: true,
  startSec: 2.5,
  durationSec: 7080,
  title: 'Dune',
  subtitle: '2021',
  image: 'https://kroma.example/art/it1.jpg',
  textTracks: [],
  activeTrackIds: [],
};

const FILE: GoogleCastLoad = {
  ...REMUX,
  url: 'https://kroma.example/api/items/it1/stream?t=T',
  contentType: 'video/mp4',
  hls: false,
  startSec: 30,
  subtitle: null,
  image: null,
  textTracks: [{ id: 1, url: 'https://kroma.example/s/0.vtt', name: 'English', language: null }],
  activeTrackIds: [1],
};

function setup(prepare: (context: ReturnType<typeof fakeCastSdk>['context']) => void = () => {}) {
  const { page, context } = fakeCastSdk();
  prepare(context);
  const sdk = readCastSdk(page);
  const bridge = sdk && createWebGoogleCast(sdk);
  if (!bridge) {
    throw new Error('the fake SDK makes a bridge');
  }
  return { bridge, context };
}

async function playing(request: GoogleCastLoad = REMUX) {
  const ctx = setup();
  await ctx.bridge.connect();
  await ctx.bridge.load(request);
  const media = ctx.context.session?.media;
  if (!media) {
    throw new Error('the load started a media session');
  }
  return { ...ctx, media };
}

function sent(call: unknown[] | undefined): Named {
  const request = call?.[0];
  if (!(request instanceof Named)) {
    throw new Error('the SDK was given a request');
  }
  return request;
}

describe('setting the SDK up', () => {
  it('asks for the Default Media Receiver and to rejoin a session of this origin', () => {
    const { context } = setup();

    expect(context.setOptions).toHaveBeenCalledWith({
      receiverApplicationId: 'CC1AD845',
      autoJoinPolicy: 'origin_scoped',
    });
  });

  it('has no bridge when the context is not shaped as documented', () => {
    const { page } = fakeCastSdk();
    page.cast.framework.CastContext.getInstance = () => ({ setOptions: () => undefined });
    const sdk = readCastSdk(page);

    expect(sdk && createWebGoogleCast(sdk)).toBeNull();
  });

  it('has no SDK when the page defines none', () => {
    expect(readCastSdk({})).toBeNull();
  });
});

describe('what the bridge says', () => {
  it('is unavailable until a Cast device is in reach', () => {
    const { bridge, context } = setup();
    expect(bridge.snapshot().available).toBe(false);

    context.reach('NOT_CONNECTED');

    expect(bridge.snapshot().available).toBe(true);
    expect(bridge.snapshot().devices).toEqual([]);
  });

  it('hands out the same snapshot until something changes', () => {
    const { bridge, context } = setup();
    const heard = vi.fn();
    bridge.subscribe(heard);
    const first = bridge.snapshot();

    context.emit('caststatechanged');

    expect(bridge.snapshot()).toBe(first);
    expect(heard).not.toHaveBeenCalled();
  });

  it('stops telling a listener that left', () => {
    const { bridge, context } = setup();
    const heard = vi.fn();
    bridge.subscribe(heard)();

    context.reach('NOT_CONNECTED');

    expect(heard).not.toHaveBeenCalled();
  });

  it('rejoins a session this origin left open, with what it plays', () => {
    const { bridge } = setup((context) => {
      context.open({ friendlyName: 'Chambre', label: 'def456' }).media = new FakeMedia();
    });

    expect(bridge.snapshot().connected).toEqual({ id: 'def456', name: 'Chambre', model: null });
    expect(bridge.snapshot().media?.state).toBe('buffering');
  });

  it('keeps a device whose name the SDK sent unescaped', () => {
    const { bridge } = setup((context) => {
      context.open({ friendlyName: '100%', label: 'x' });
    });

    expect(bridge.snapshot().connected?.name).toBe('100%');
  });

  it('still says a session is open when the device is not described', () => {
    const { bridge } = setup((context) => {
      context.open(null);
    });

    expect(bridge.snapshot().connected).toEqual({ id: 'cast', name: '', model: null });
  });
});

describe('opening and closing a session', () => {
  it('opens the chooser of the browser and names the device it opened with', async () => {
    const { bridge, context } = setup();

    const opened = bridge.connect();

    expect(context.requestSession).toHaveBeenCalledOnce();
    expect(await opened).toBe(true);
    expect(bridge.snapshot().connected).toEqual({ id: 'abc123', name: 'Salon TV', model: null });
  });

  it('opens nothing when the chooser is closed', async () => {
    const { bridge, context } = setup();
    context.requestSession.mockRejectedValueOnce('cancel');

    expect(await bridge.connect()).toBe(false);
    expect(bridge.snapshot().connected).toBeNull();
  });

  it('opens nothing when the SDK answers with an error code', async () => {
    const { bridge, context } = setup();
    context.requestSession.mockResolvedValueOnce('receiver_unavailable');

    expect(await bridge.connect()).toBe(false);
  });

  it('stops the receiver when it ends the session', async () => {
    const { bridge, context } = await playing();

    await bridge.end();

    expect(context.endCurrentSession).toHaveBeenCalledWith(true);
    expect(bridge.snapshot().connected).toBeNull();
    expect(bridge.snapshot().media).toBeNull();
  });
});

describe('loading a title', () => {
  it('declares a remux as buffered fMP4 HLS, with its title, art and start', async () => {
    const { context } = await playing(REMUX);

    const load = sent(context.session?.loadMedia.mock.lastCall);
    const info = load.args[0];
    expect(info).toBeInstanceOf(FakeMediaInfo);
    expect(info).toMatchObject({
      contentId: REMUX.url,
      contentType: 'application/x-mpegURL',
      streamType: 'BUFFERED',
      duration: 7080,
      customData: { itemId: 'it1' },
      hlsSegmentFormat: 'fmp4',
      hlsVideoSegmentFormat: 'fmp4',
      metadata: { title: 'Dune', subtitle: '2021', images: [{ args: [REMUX.image] }] },
    });
    expect(load).toMatchObject({ autoplay: true, currentTime: 2.5, activeTrackIds: [] });
  });

  it('side-loads the text tracks of a file as WebVTT subtitles', async () => {
    const { context } = await playing(FILE);

    const info = sent(context.session?.loadMedia.mock.lastCall).args[0];
    expect(info).toMatchObject({
      tracks: [
        {
          args: [1, 'TEXT'],
          trackContentId: 'https://kroma.example/s/0.vtt',
          trackContentType: 'text/vtt',
          subtype: 'SUBTITLES',
          name: 'English',
          language: 'und',
        },
      ],
    });
    expect(info).not.toHaveProperty('hlsSegmentFormat');
    expect(info).not.toHaveProperty('metadata.subtitle');
  });

  it('refuses a load while no session is open', async () => {
    const { bridge } = setup();

    await expect(bridge.load(REMUX)).rejects.toThrow();
  });

  it('refuses a load the TV refused', async () => {
    const { bridge, context } = setup();
    await bridge.connect();
    context.session?.loadMedia.mockRejectedValueOnce('load_media_failed');

    await expect(bridge.load(REMUX)).rejects.toThrow();
  });

  it('refuses a load the SDK answered with an error code', async () => {
    const { bridge, context } = setup();
    await bridge.connect();
    context.session?.loadMedia.mockResolvedValueOnce('session_error');

    await expect(bridge.load(REMUX)).rejects.toThrow();
  });
});
