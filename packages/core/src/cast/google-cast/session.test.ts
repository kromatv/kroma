import { KromaApiError } from '@kromatv/client';
import type { CastCommand } from '@kromatv/client/cast';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoogleCastSnapshot } from './bridge';
import { GoogleCastSession } from './session';
import type { GoogleCastSessionOptions } from './session-options';
import { castClient, castItem, fakeBridge, keyOnly, mediaStatus, onPage } from './testing';

const FILM = ItemId.parse('it1');
const CHOOSER = 'googlecast.browser';
const SALON = { id: 'chromecast-1', name: 'Salon', model: null };
const REMUX = castItem({ container: 'mkv', durationMs: 7_200_000 });
const ENDLESS = castItem({ durationMs: null });

interface Setup {
  items?: MediaItem[];
  snapshot?: Partial<GoogleCastSnapshot>;
  options?: Partial<GoogleCastSessionOptions>;
}

function setup({ items = [castItem()], snapshot = {}, options = {} }: Setup = {}) {
  const { bridge, set } = fakeBridge(snapshot);
  const client = castClient(items);
  const refreshSession = vi.spyOn(client, 'refreshSession');
  const onFailure = vi.fn();
  const masterStart = vi.fn((_url: string, at: number) => Promise.resolve(Math.max(0, at - 2.5)));
  const session = new GoogleCastSession({
    bridge,
    client,
    t: keyOnly,
    absolute: onPage,
    masterStart,
    onFailure,
    ...options,
  });
  const leave = session.subscribe(() => undefined);
  return { session, bridge, set, client, refreshSession, onFailure, masterStart, leave };
}

function lastLoad(bridge: ReturnType<typeof fakeBridge>['bridge']) {
  const request = bridge.load.mock.lastCall?.[0];
  if (!request) {
    throw new Error('nothing was loaded');
  }
  return request;
}

async function casting(items: MediaItem[] = [castItem()], startMs = 0) {
  const ctx = setup({ items });
  expect(await ctx.session.play(CHOOSER, FILM, startMs)).toBeNull();
  ctx.set({ media: mediaStatus({ positionSec: startMs > 0 ? 2.5 : 0 }) });
  return ctx;
}

const send = (ctx: { session: GoogleCastSession }, command: CastCommand) =>
  ctx.session.send(command);

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});

describe('the rows', () => {
  it('lists the chooser row, then the device by name once a session opens', async () => {
    const { session } = setup();
    const heard = vi.fn();
    session.subscribe(heard);

    expect(session.receivers().map((r) => r.name)).toEqual(['cast.googleCast']);
    await session.connect(CHOOSER);

    expect(session.receivers().map((r) => r.name)).toEqual(['Salon']);
    expect(heard).toHaveBeenCalled();
  });

  it('hands out the same rows until something changes', () => {
    const { session } = setup();

    expect(session.receivers()).toBe(session.receivers());
  });

  it('names the row of the device a session is open with', async () => {
    const { session } = setup();

    expect(session.connectedRow()).toBeNull();
    await session.connect(CHOOSER);

    expect(session.connectedRow()).toBe(CHOOSER);
  });

  it('hands out its readers bound, so they can be passed on as they are', () => {
    const { session } = setup();
    const { receivers, position, connectedRow } = session;

    expect(receivers()).toBe(session.receivers());
    expect(position()).toBe(0);
    expect(connectedRow()).toBeNull();
  });

  it('listens to the bridge only while something listens to it', () => {
    const { session, set, leave } = setup();
    const heard = vi.fn();
    session.subscribe(heard)();
    leave();

    set({ connected: SALON });

    expect(heard).not.toHaveBeenCalled();
    expect(session.receivers()[0]?.name).toBe('cast.googleCast');
  });

  it('catches up with the bridge when listened to again', () => {
    const { session, set, leave } = setup();
    leave();
    set({ connected: SALON });

    session.subscribe(vi.fn());

    expect(session.receivers()[0]?.name).toBe('Salon');
  });

  it('draws its rows again in another language', () => {
    const { session } = setup();
    const heard = vi.fn();
    session.subscribe(heard);

    session.relabel((key: string, _vars?: unknown) => `fr:${key}`);

    expect(session.receivers()[0]?.name).toBe('fr:cast.googleCast');
    expect(heard).toHaveBeenCalled();
  });

  it('draws nothing again for the language it already speaks', () => {
    const { session } = setup();
    const heard = vi.fn();
    session.subscribe(heard);
    const rows = session.receivers();

    session.relabel(keyOnly);

    expect(session.receivers()).toBe(rows);
    expect(heard).not.toHaveBeenCalled();
  });

  it('stops saving the resume point once nothing listens', async () => {
    const ctx = await casting();
    ctx.leave();
    vi.mocked(ctx.client.playback.save).mockClear();

    await vi.advanceTimersByTimeAsync(20_000);

    expect(ctx.client.playback.save).not.toHaveBeenCalled();
  });
});

describe('starting a title', () => {
  it('asks the bridge for a session before the call returns', () => {
    const { session, bridge } = setup();

    void session.play(CHOOSER, FILM, 0);

    expect(bridge.connect).toHaveBeenCalledWith(undefined);
  });

  it('opens no second session with the device already connected', async () => {
    const { session, bridge } = setup({ snapshot: { connected: SALON } });

    await session.play(CHOOSER, FILM, 0);

    expect(bridge.connect).not.toHaveBeenCalled();
  });

  it('asks a phone for the device behind the row', async () => {
    const { session, bridge } = setup({ snapshot: { devices: [SALON] } });

    await session.play('googlecast.chromecast-1', FILM, 0);

    expect(bridge.connect).toHaveBeenCalledWith('chromecast-1');
  });

  it('says no device was chosen when the chooser closes empty', async () => {
    const { session, bridge } = setup();
    bridge.connect.mockResolvedValueOnce(false);

    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.notChosen');
    expect(bridge.load).not.toHaveBeenCalled();
  });

  it('says so too when the session cannot be opened', async () => {
    const { session, bridge } = setup();
    bridge.connect.mockRejectedValueOnce(new Error('CHANNEL_ERROR'));

    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.notChosen');
  });

  it('says the title is gone when the catalog answers 404', async () => {
    const { session, client } = setup();
    vi.mocked(client.media.item).mockRejectedValueOnce(new KromaApiError(404, 'gone'));

    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.titleGone');
  });

  it('fails plainly when the catalog cannot be reached', async () => {
    const { session, client } = setup();
    vi.mocked(client.media.item)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new KromaApiError(503, 'busy'));

    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.failed');
    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.failed');
  });

  it('refreshes the media ticket before building the LOAD', async () => {
    const { session, bridge, refreshSession } = setup();

    await session.play(CHOOSER, FILM, 30_000);

    expect(refreshSession).toHaveBeenCalled();
    expect(lastLoad(bridge)).toMatchObject({ itemId: 'it1', startSec: 2.5 });
    expect(lastLoad(bridge).url).toContain('/hls/copy/30/1/');
    expect(bridge.pause).not.toHaveBeenCalled();
    expect(session.receivers()[0]?.nowPlaying?.item.id).toBe('it1');
  });

  it('sends the URL as it is when the client builds whole ones', async () => {
    const { session, bridge } = setup({ options: { absolute: undefined } });

    await session.play(CHOOSER, FILM, 0);

    expect(lastLoad(bridge).url).toMatch(/^\/api\/items\/it1\/hls\//);
  });

  it('sends the TV nothing for a title given up while its stream was looked up', async () => {
    const { session, bridge, masterStart } = setup();
    masterStart.mockImplementationOnce(async (_url, at) => {
      await session.send({ type: 'stop' });
      return at;
    });

    expect(await session.play(CHOOSER, FILM, 0)).toBeNull();
    expect(bridge.load).not.toHaveBeenCalled();
    expect(session.title()).toBeNull();
  });

  it('waits at the start asked for, playing, while the title is on its way', async () => {
    const { session, bridge } = setup();
    bridge.load.mockReturnValue(new Promise(() => undefined));
    void session.play(CHOOSER, FILM, 30_000);

    await vi.advanceTimersByTimeAsync(5000);
    await session.send({ type: 'togglePlay' });

    expect(session.position()).toBe(30_000);
    expect(session.receivers()[0]?.nowPlaying?.state).toBe('buffering');
  });

  it.each([
    ['another title', { type: 'play', itemId: ItemId.parse('it2'), positionMs: 0 }, 'it2'],
    ['a stop', { type: 'stop' }, undefined],
  ] satisfies [string, CastCommand, string | undefined][])(
    'forgets a title still on its way once %s replaces it',
    async (_name, command, shown) => {
      const { session, bridge } = setup({ items: [castItem(), castItem({ id: 'it2' })] });
      bridge.load.mockImplementationOnce(async () => {
        await session.send(command);
      });

      expect(await session.play(CHOOSER, FILM, 0)).toBeNull();
      expect(session.receivers()[0]?.nowPlaying?.item.id).toBe(shown);
    },
  );
});

describe('stepping down', () => {
  const UHD = castItem({
    container: 'mkv',
    video: { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 },
  });
  const HD = castItem({
    container: 'mkv',
    video: { codec: 'hevc', width: 1920, height: 1080, hdr: false, bitDepth: 8 },
  });

  it('loads on the next rung when the TV refuses the LOAD', async () => {
    const { session, bridge } = setup({ items: [UHD] });
    bridge.load.mockRejectedValueOnce(new Error('LOAD_FAILED'));

    expect(await session.play(CHOOSER, FILM, 0)).toBeNull();

    expect(bridge.load).toHaveBeenCalledTimes(2);
    expect(lastLoad(bridge).url).toContain('video=hevc,h264,vp9&maxw=1920');
  });

  it('fails once every rung refused', async () => {
    const { session, bridge } = setup({ items: [UHD] });
    bridge.load.mockRejectedValue(new Error('LOAD_FAILED'));

    expect(await session.play(CHOOSER, FILM, 0)).toBe('cast.failed');
    expect(bridge.load).toHaveBeenCalledTimes(3);
    expect(session.receivers()[0]?.nowPlaying).toBeUndefined();
  });

  it('reloads on the next rung when the TV errors right after the load', async () => {
    const { session, bridge, set } = setup({ items: [UHD] });
    await session.play(CHOOSER, FILM, 60_000);

    set({ media: mediaStatus({ state: 'idle', idleReason: 'error' }) });
    await vi.advanceTimersByTimeAsync(0);

    expect(bridge.load).toHaveBeenCalledTimes(2);
    expect(lastLoad(bridge).url).toMatch(/copy\/60\/1\/.*video=hevc,h264,vp9&maxw=1920/);
    expect(bridge.pause).not.toHaveBeenCalled();
  });

  it('says so when the TV errors on a title, then refuses every rung below', async () => {
    const { session, bridge, set, onFailure } = setup({ items: [UHD] });
    await session.play(CHOOSER, FILM, 0);
    bridge.load.mockRejectedValue(new Error('LOAD_FAILED'));

    set({ media: mediaStatus({ state: 'idle', idleReason: 'error' }) });
    await vi.advanceTimersByTimeAsync(0);

    expect(bridge.load).toHaveBeenCalledTimes(3);
    expect(onFailure).toHaveBeenCalledExactlyOnceWith('cast.failed');
  });

  it('has no rung left when the TV errors on the last one', async () => {
    const { session, bridge, set, onFailure } = setup({ items: [UHD] });
    bridge.load.mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error());
    await session.play(CHOOSER, FILM, 0);

    set({ media: mediaStatus({ state: 'idle', idleReason: 'error' }) });

    expect(onFailure).toHaveBeenCalledWith('cast.failed');
  });

  it('keeps the rung that worked for the next title on that device', async () => {
    const { session, bridge } = setup({ items: [UHD] });
    bridge.load.mockRejectedValueOnce(new Error('LOAD_FAILED'));
    await session.play(CHOOSER, FILM, 0);

    await session.play(CHOOSER, FILM, 0);

    expect(bridge.load).toHaveBeenCalledTimes(3);
    expect(lastLoad(bridge).url).toContain('video=hevc,h264,vp9&maxw=1920');
  });

  it('reloads on the next rung when the TV takes its time to refuse', async () => {
    const { session, bridge, set } = setup({ items: [UHD] });
    await session.play(CHOOSER, FILM, 0);
    await vi.advanceTimersByTimeAsync(24_000);

    set({ media: mediaStatus({ state: 'idle', idleReason: 'error' }) });
    await vi.advanceTimersByTimeAsync(0);

    expect(bridge.load).toHaveBeenCalledTimes(2);
  });

  it('loads on the next rung when no picture came and the TV said nothing of it', async () => {
    const { session, bridge, onFailure } = setup({ items: [HD] });
    await session.play(CHOOSER, FILM, 60_000);

    await vi.advanceTimersByTimeAsync(24_999);
    expect(bridge.load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(bridge.load).toHaveBeenCalledTimes(2);
    expect(lastLoad(bridge).url).toMatch(/copy\/60\/1\/.*video=h264&maxw=1920/);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('says so when no picture came on the last rung either', async () => {
    const { session, bridge, onFailure } = setup({ items: [HD] });
    await session.play(CHOOSER, FILM, 0);

    await vi.advanceTimersByTimeAsync(25_000 + 59_999);
    expect(onFailure).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(bridge.load).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenCalledWith('cast.failed');
    expect(session.receivers()[0]?.nowPlaying).toBeUndefined();
  });

  it.each(['playing', 'paused'] as const)('waits no more once the TV is %s', async (state) => {
    const { session, bridge, set } = setup({ items: [HD] });
    await session.play(CHOOSER, FILM, 0);
    set({ media: mediaStatus({ state }) });
    set({ media: mediaStatus({ state: 'buffering' }) });

    await vi.advanceTimersByTimeAsync(120_000);

    expect(bridge.load).toHaveBeenCalledTimes(1);
  });

  it('loads on the next rung when the TV never answers the LOAD', async () => {
    const { session, bridge } = setup({ items: [HD] });
    bridge.load.mockReturnValueOnce(new Promise(() => undefined));
    const played = session.play(CHOOSER, FILM, 0);

    await vi.advanceTimersByTimeAsync(30_000);

    expect(await played).toBeNull();
    expect(lastLoad(bridge).url).toContain('video=h264&maxw=1920');
  });

  it('waits for no picture while nothing listens to it', async () => {
    const { session, bridge, leave } = setup({ items: [HD] });
    await session.play(CHOOSER, FILM, 0);
    leave();

    await vi.advanceTimersByTimeAsync(120_000);
    expect(bridge.load).toHaveBeenCalledTimes(1);
    session.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(25_000);

    expect(bridge.load).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['whoever listened stays', false],
    ['somebody listens again', true],
  ])('waits for no picture of a title being replaced while %s', async (_who, again) => {
    const next = castItem({ id: 'it2' });
    const { session, bridge, leave } = setup({ items: [HD, next] });
    await session.play(CHOOSER, FILM, 0);
    bridge.load.mockReturnValueOnce(new Promise(() => undefined));
    void session.play(CHOOSER, next.id, 0);
    await vi.advanceTimersByTimeAsync(0);
    if (again) {
      leave();
      session.subscribe(() => undefined);
    }

    await vi.advanceTimersByTimeAsync(25_000);

    expect(bridge.load.mock.calls.map(([load]) => load.itemId)).toEqual(['it1', 'it2']);
  });

  it('leaves the TV alone when nothing listens any more once it took the title', async () => {
    const { session, bridge, client, leave } = setup({ items: [HD] });
    const played = session.play(CHOOSER, FILM, 0);
    leave();
    await played;

    await vi.advanceTimersByTimeAsync(120_000);

    expect(bridge.load).toHaveBeenCalledTimes(1);
    expect(client.playback.save).not.toHaveBeenCalled();
  });

  it('goes straight to H.264 when a cap on the picture would change nothing', async () => {
    const { session, bridge } = setup({ items: [HD] });
    bridge.load.mockRejectedValueOnce(new Error('LOAD_FAILED'));

    expect(await session.play(CHOOSER, FILM, 0)).toBeNull();

    expect(bridge.load).toHaveBeenCalledTimes(2);
    expect(lastLoad(bridge).url).toContain('video=h264&maxw=1920');
  });

  it('gives up on an error once the title has played for a while, and says so', async () => {
    const { session, bridge, set, onFailure } = setup({ items: [UHD] });
    await session.play(CHOOSER, FILM, 0);
    set({ media: mediaStatus() });
    await vi.advanceTimersByTimeAsync(20_000);

    set({ media: mediaStatus({ state: 'idle', idleReason: 'error' }) });

    expect(bridge.load).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledWith('cast.failed');
    expect(session.receivers()[0]?.nowPlaying).toBeUndefined();
  });
});

describe('the position', () => {
  it('counts a remux from where the anchored stream starts', async () => {
    const { session, set } = setup({ items: [REMUX] });
    await session.play(CHOOSER, FILM, 600_000);

    set({ media: mediaStatus({ positionSec: 2.5 }) });

    expect(session.position()).toBe(600_000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(session.position()).toBe(601_000);
    expect(session.receivers()[0]?.nowPlaying?.positionMs).toBe(600_000);
  });

  it('holds still while paused', async () => {
    const { session, set } = setup({ items: [REMUX] });
    await session.play(CHOOSER, FILM, 600_000);

    set({ media: mediaStatus({ positionSec: 2.5, state: 'paused' }) });
    await vi.advanceTimersByTimeAsync(5000);

    expect(session.position()).toBe(600_000);
  });

  it('reads zero with nothing cast', () => {
    expect(setup().session.position()).toBe(0);
  });
});

describe('transport orders', () => {
  it.each([
    { type: 'pause' },
    { type: 'resume' },
    { type: 'seek', positionMs: 5 },
    { type: 'setAudio', index: 1 },
    { type: 'setSubtitle', index: null },
    { type: 'skipNext' },
  ] satisfies CastCommand[])('fails $type while nothing is cast', async (command) => {
    expect(await send(setup(), command)).toBe('cast.failed');
  });

  it('pauses, saving where it stopped, and resumes', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 12 }) });

    expect(await send(ctx, { type: 'togglePlay' })).toBeNull();
    expect(ctx.bridge.pause).toHaveBeenCalled();
    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 12_000, 100_000);

    expect(await send(ctx, { type: 'togglePlay' })).toBeNull();
    expect(ctx.bridge.play).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(ctx.session.position()).toBe(13_000);
  });

  it('pauses a title the TV is still buffering', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ state: 'buffering' }) });

    await send(ctx, { type: 'togglePlay' });

    expect(ctx.bridge.pause).toHaveBeenCalled();
  });

  it('resumes a title paused before the TV had anything to show', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ state: 'idle' }) });
    await send(ctx, { type: 'togglePlay' });

    await send(ctx, { type: 'togglePlay' });

    expect(ctx.bridge.pause).toHaveBeenCalledTimes(1);
    expect(ctx.bridge.play).toHaveBeenCalledTimes(1);
  });

  it('fails an order the TV did not take', async () => {
    const ctx = await casting();
    ctx.bridge.pause.mockRejectedValueOnce(new Error('TIMEOUT'));

    expect(await send(ctx, { type: 'pause' })).toBe('cast.failed');
  });

  it('resumes a title paused a moment where it is', async () => {
    const ctx = await casting([REMUX], 60_000);
    ctx.set({ media: mediaStatus({ positionSec: 2.5, state: 'paused' }) });
    await vi.advanceTimersByTimeAsync(10_000);

    await send(ctx, { type: 'resume' });

    expect(ctx.bridge.play).toHaveBeenCalled();
    expect(ctx.bridge.load).toHaveBeenCalledTimes(1);
  });

  it('reloads a title paused past the reap instead of resuming it', async () => {
    const ctx = await casting([REMUX], 600_000);
    ctx.set({ media: mediaStatus({ positionSec: 2.5, state: 'paused' }) });
    await vi.advanceTimersByTimeAsync(151_000);

    expect(await send(ctx, { type: 'resume' })).toBeNull();

    expect(ctx.bridge.play).not.toHaveBeenCalled();
    expect(ctx.bridge.pause).not.toHaveBeenCalled();
    expect(lastLoad(ctx.bridge).url).toContain('/hls/copy/600/1/');
  });

  it.each([
    [10_000, 60],
    [60_000, 100],
    [-60_000, 0],
  ])('skips %i ms from where the playhead is, inside the title', async (deltaMs, to) => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 50 }) });

    await send(ctx, { type: 'skip', deltaMs });

    expect(lastLoad(ctx.bridge).url).toContain(`/hls/copy/${to}/1/`);
  });

  it.each([
    ['an MKV', REMUX],
    ['an MP4', castItem({ durationMs: 7_200_000 })],
  ])('seeks %s by reloading at a new anchor', async (_name, item) => {
    const ctx = await casting([item], 600_000);

    await send(ctx, { type: 'seek', positionMs: 1_200_000 });

    expect(lastLoad(ctx.bridge)).toMatchObject({ startSec: 2.5 });
    expect(lastLoad(ctx.bridge).url).toContain('/hls/copy/1200/1/');
    expect(ctx.session.position()).toBe(1_200_000);
  });

  it('seeks a title of unknown length as far as it is asked to', async () => {
    const ctx = await casting([ENDLESS]);

    await send(ctx, { type: 'seek', positionMs: 1_200_000 });

    expect(lastLoad(ctx.bridge)).toMatchObject({ durationSec: null });
    expect(lastLoad(ctx.bridge).url).toContain('/hls/copy/1200/1/');
    expect(ctx.session.receivers()[0]?.nowPlaying?.durationMs).toBeNull();
  });

  it('pauses again after a seek made while paused', async () => {
    const ctx = await casting([REMUX], 600_000);
    ctx.set({ media: mediaStatus({ positionSec: 2.5, state: 'paused' }) });

    await send(ctx, { type: 'seek', positionMs: 1_200_000 });

    expect(ctx.bridge.pause).toHaveBeenCalled();
  });

  it('stays paused through two seeks in a row', async () => {
    const ctx = await casting([REMUX], 600_000);
    ctx.set({ media: mediaStatus({ positionSec: 2.5, state: 'paused' }) });

    void send(ctx, { type: 'seek', positionMs: 1_200_000 });
    await send(ctx, { type: 'seek', positionMs: 1_800_000 });

    expect(ctx.bridge.pause).toHaveBeenCalled();
    expect(ctx.session.position()).toBe(1_800_000);
  });

  it('plays the next episode from the top', async () => {
    const next = castItem({ id: 'it2', kind: 'episode' });
    const ctx = await casting([castItem({ kind: 'episode' }), next]);
    vi.mocked(ctx.client.playback.nextEpisode).mockResolvedValueOnce(next);

    expect(await send(ctx, { type: 'skipNext' })).toBeNull();

    expect(lastLoad(ctx.bridge)).toMatchObject({ itemId: 'it2', startSec: 0 });
  });

  it('fails skipNext on the last episode', async () => {
    const ctx = await casting();

    expect(await send(ctx, { type: 'skipNext' })).toBe('cast.failed');
  });

  it('plays another title on order', async () => {
    const other = castItem({ id: 'it2' });
    const ctx = await casting([castItem(), other]);

    await send(ctx, { type: 'play', itemId: ItemId.parse('it2'), positionMs: 5000 });

    expect(lastLoad(ctx.bridge)).toMatchObject({ itemId: 'it2', startSec: 2.5 });
    expect(lastLoad(ctx.bridge).url).toContain('/hls/copy/5/1/');
  });

  it('plays a title from the top when the order names no position', async () => {
    const ctx = await casting([castItem(), castItem({ id: 'it2' })], 60_000);

    await send(ctx, { type: 'play', itemId: ItemId.parse('it2') });

    expect(lastLoad(ctx.bridge).url).toContain('/items/it2/hls/copy/0/1/');
  });

  it('fails to play a title while no device is connected to take it', async () => {
    const ctx = setup();
    ctx.bridge.load.mockRejectedValue(new Error('NO_SESSION'));

    expect(await send(ctx, { type: 'play', itemId: FILM, positionMs: 0 })).toBe('cast.failed');
    expect(ctx.session.title()).toBeNull();
  });

  it('stops the TV, saves the spot and ends the session', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 30, state: 'paused' }) });

    expect(await send(ctx, { type: 'stop' })).toBeNull();

    expect(ctx.bridge.end).toHaveBeenCalled();
    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 30_000, 100_000);
    expect(ctx.session.receivers()[0]?.nowPlaying).toBeUndefined();
  });

  it('fails a stop the TV did not take', async () => {
    const ctx = await casting();
    ctx.bridge.end.mockRejectedValueOnce(new Error('CHANNEL_ERROR'));

    expect(await send(ctx, { type: 'stop' })).toBe('cast.failed');
  });
});

describe('track orders', () => {
  const DUBBED = castItem({
    container: 'mkv',
    durationMs: 7_200_000,
    audioTracks: [
      { index: 1, codec: 'aac', channels: 2, language: 'eng', default: true },
      { index: 2, codec: 'aac', channels: 2, language: 'fre', default: false },
    ],
    subtitles: [
      { language: 'eng', codec: 'subrip' },
      { language: 'fre', codec: 'subrip' },
      { language: 'eng', codec: 'hdmv_pgs_subtitle' },
    ],
  });

  it('reloads at the same spot on another audio track', async () => {
    const ctx = await casting([DUBBED], 600_000);

    expect(await send(ctx, { type: 'setAudio', index: 2 })).toBeNull();

    expect(lastLoad(ctx.bridge).url).toContain('/hls/copy/600/2/');
    expect(ctx.session.receivers()[0]?.nowPlaying?.audioIndex).toBe(2);
    expect(ctx.bridge.pause).not.toHaveBeenCalled();
  });

  it('keeps the audio track chosen a moment before a subtitle', async () => {
    const ctx = await casting([DUBBED], 600_000);

    void send(ctx, { type: 'setAudio', index: 2 });
    await send(ctx, { type: 'setSubtitle', index: 1 });

    expect(lastLoad(ctx.bridge).url).toMatch(/copy\/600\/2\/.*subtitle=1/);
  });

  it('does nothing for the audio track already playing', async () => {
    const ctx = await casting([DUBBED]);

    await send(ctx, { type: 'setAudio', index: 1 });

    expect(ctx.bridge.load).toHaveBeenCalledTimes(1);
  });

  it('reloads with the subtitle in the master, then shows it', async () => {
    const ctx = await casting([DUBBED], 600_000);

    await send(ctx, { type: 'setSubtitle', index: 1 });
    expect(ctx.session.receivers()[0]?.nowPlaying?.subtitleIndex).toBe(1);
    expect(lastLoad(ctx.bridge).url).toContain('subtitle=1');
    expect(ctx.bridge.setActiveTracks).not.toHaveBeenCalled();

    const text = { id: 4, kind: 'text' as const, name: null, language: 'fr' };
    ctx.set({ media: mediaStatus({ positionSec: 2.5, tracks: [text] }) });
    expect(ctx.bridge.setActiveTracks).toHaveBeenCalledWith([4]);
    expect(ctx.bridge.pause).not.toHaveBeenCalled();
  });

  it('hides and shows the subtitle the stream already carries without a reload', async () => {
    const ctx = await casting([DUBBED], 600_000);
    await send(ctx, { type: 'setSubtitle', index: 1 });
    const text = { id: 4, kind: 'text' as const, name: null, language: 'fr' };
    ctx.set({ media: mediaStatus({ positionSec: 2.5, tracks: [text] }) });

    await send(ctx, { type: 'setSubtitle', index: null });
    expect(ctx.bridge.setActiveTracks).toHaveBeenLastCalledWith([]);

    await send(ctx, { type: 'setSubtitle', index: 1 });
    expect(ctx.bridge.setActiveTracks).toHaveBeenLastCalledWith([4]);
    expect(ctx.bridge.load).toHaveBeenCalledTimes(2);
  });

  it('shows a subtitle hidden and asked for again once the TV lists its track', async () => {
    const ctx = await casting([DUBBED], 600_000);
    await send(ctx, { type: 'setSubtitle', index: 1 });
    await send(ctx, { type: 'setSubtitle', index: null });
    ctx.bridge.setActiveTracks.mockClear();

    const asked = await send(ctx, { type: 'setSubtitle', index: 1 });
    const early = [...ctx.bridge.setActiveTracks.mock.calls];
    const text = { id: 4, kind: 'text' as const, name: null, language: 'fr' };
    ctx.set({ media: mediaStatus({ positionSec: 2.5, tracks: [text] }) });

    expect(asked).toBeNull();
    expect(early).toEqual([]);
    expect(ctx.bridge.setActiveTracks).toHaveBeenCalledExactlyOnceWith([4]);
  });

  it('refuses a picture subtitle, which a TV cannot be sent', async () => {
    const ctx = await casting([DUBBED]);

    expect(await send(ctx, { type: 'setSubtitle', index: 2 })).toBe('cast.failed');
  });
});

describe('the resume point', () => {
  it('is saved every ten seconds while the title plays', async () => {
    const ctx = await casting();
    vi.mocked(ctx.client.playback.save).mockClear();

    await vi.advanceTimersByTimeAsync(10_000);

    expect(ctx.client.playback.save).toHaveBeenCalledWith('it1', 10_000, 100_000);
  });

  it('is left alone while the title is on its way to another spot', async () => {
    const ctx = await casting();
    ctx.bridge.load.mockReturnValue(new Promise(() => undefined));
    void send(ctx, { type: 'seek', positionMs: 50_000 });
    vi.mocked(ctx.client.playback.save).mockClear();

    await vi.advanceTimersByTimeAsync(10_000);

    expect(ctx.client.playback.save).not.toHaveBeenCalled();
  });

  it('is saved when the TV pauses by itself', async () => {
    const ctx = await casting();

    ctx.set({ media: mediaStatus({ positionSec: 20, state: 'paused' }) });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 20_000, 100_000);
  });

  it('is saved at the end once the title finished', async () => {
    const ctx = await casting();

    ctx.set({ media: mediaStatus({ state: 'idle', idleReason: 'finished' }) });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 100_000, 100_000);
    expect(ctx.session.receivers()[0]?.nowPlaying).toBeUndefined();
  });

  it('is saved where the TV was once a title of unknown length finished', async () => {
    const ctx = await casting([ENDLESS]);
    ctx.set({ media: mediaStatus({ positionSec: 44 }) });

    ctx.set({ media: mediaStatus({ state: 'idle', idleReason: 'finished' }) });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 44_000, null);
  });

  it('is saved where it was when another remote stops the title, which is no failure', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 33 }) });

    ctx.set({ media: mediaStatus({ state: 'idle', idleReason: 'cancelled' }) });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 33_000, 100_000);
    expect(ctx.session.title()).toBeNull();
    expect(ctx.onFailure).not.toHaveBeenCalled();
  });

  it('is saved where it was when the session ends', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 33, state: 'paused' }) });

    ctx.set({ connected: null, media: null });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 33_000, 100_000);
    expect(ctx.session.receivers()).toEqual([expect.objectContaining({ name: 'cast.googleCast' })]);
  });

  it('is saved when another sender puts something else on the TV', async () => {
    const ctx = await casting();
    ctx.set({ media: mediaStatus({ positionSec: 44, state: 'paused' }) });

    ctx.set({ media: mediaStatus({ itemId: null, state: 'playing' }) });

    expect(ctx.client.playback.save).toHaveBeenLastCalledWith('it1', 44_000, 100_000);
    expect(ctx.session.receivers()[0]?.nowPlaying).toBeUndefined();
  });
});

describe('a title this device had put on the TV before it was closed', () => {
  const note = { itemId: FILM, originSec: 597.5, audioIndex: 1, rung: 0 };
  const media = mediaStatus({ note, positionSec: 30 });
  const back = { snapshot: { connected: SALON }, options: { mine: () => FILM } };

  it('is taken back where the TV is, and driven as before', async () => {
    const ctx = setup({ ...back, items: [REMUX] });

    ctx.set({ media });
    await vi.advanceTimersByTimeAsync(0);

    expect(ctx.session.position()).toBe(627_500);
    expect(ctx.session.receivers()[0]?.nowPlaying?.state).toBe('playing');
    expect(await send(ctx, { type: 'pause' })).toBeNull();
    expect(ctx.bridge.pause).toHaveBeenCalledOnce();
  });

  it('gives way to a title cast while it was looked up', async () => {
    const ctx = setup({ ...back, items: [REMUX, castItem({ id: 'it2' })] });

    ctx.set({ media });
    await ctx.session.play(CHOOSER, ItemId.parse('it2'), 0);

    expect(ctx.session.title()).toBe('it2');
  });

  it('does not come back once it was stopped', async () => {
    const ctx = setup({ ...back, items: [REMUX] });
    ctx.set({ media });
    await vi.advanceTimersByTimeAsync(0);

    await send(ctx, { type: 'stop' });
    ctx.set({ connected: SALON, media });
    await vi.advanceTimersByTimeAsync(1000);

    expect(ctx.session.title()).toBeNull();
  });
});
