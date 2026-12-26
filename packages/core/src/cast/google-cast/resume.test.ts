import { ItemId } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleCastSession } from './session';
import { castClient, castItem, fakeBridge, keyOnly, mediaStatus, onPage } from './testing';

const FILM = ItemId.parse('it1');
const CHOOSER = 'googlecast.browser';
const HOUR = 3_600_000;

async function castFilm() {
  const { bridge, set } = fakeBridge();
  const client = castClient([castItem({ durationMs: 2 * HOUR })]);
  const onRest = vi.fn();
  const session = new GoogleCastSession({
    bridge,
    client,
    t: keyOnly,
    absolute: onPage,
    masterStart: (_url, at) => Promise.resolve(at),
    onRest,
  });
  session.subscribe(() => undefined);
  await session.play(CHOOSER, FILM, 0);
  const report = (positionSec: number, state: 'playing' | 'paused' = 'playing') =>
    set({ media: mediaStatus({ positionSec, state }) });
  report(300);
  const save = vi.mocked(client.playback.save);
  save.mockClear();
  return { session, set, report, save, onRest };
}

const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});

describe('a phone that slept while the TV played on', () => {
  it('saves nothing on waking, from the clock or from the report it fell asleep with', async () => {
    const { report, save } = await castFilm();
    sleep(HOUR);

    await vi.advanceTimersByTimeAsync(10_000);
    report(300);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(save).not.toHaveBeenCalled();
  });

  it('saves again once the TV says where it is', async () => {
    const { report, save } = await castFilm();
    sleep(HOUR);
    report(300);

    report(3_880);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(save).toHaveBeenCalledExactlyOnceWith('it1', 3_890_000, 2 * HOUR);
  });

  it('saves nothing for a TV that is gone when it wakes, and still says it is at rest', async () => {
    const { set, save, onRest } = await castFilm();
    sleep(HOUR);

    set({ connected: null, media: null });
    await settled();

    expect(save).not.toHaveBeenCalled();
    expect(onRest).toHaveBeenCalledOnce();
  });

  it('saves the end of a title that finished meanwhile', async () => {
    const { set, save } = await castFilm();
    sleep(HOUR);

    set({ media: mediaStatus({ state: 'idle', idleReason: 'finished' }) });

    expect(save).toHaveBeenCalledExactlyOnceWith('it1', 2 * HOUR, 2 * HOUR);
  });

  it('saves again once the TV took an order', async () => {
    const { session, report, save } = await castFilm();
    sleep(HOUR);

    await session.send({ type: 'seek', positionMs: 600_000 });
    report(0);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(save).toHaveBeenLastCalledWith('it1', 610_000, 2 * HOUR);
  });
});

describe('a title at rest', () => {
  it('is told of once its pause is saved', async () => {
    const { report, save, onRest } = await castFilm();
    const answers: ((saved: { watched: boolean }) => void)[] = [];
    save.mockReturnValueOnce(new Promise((resolve) => void answers.push(resolve)));

    report(400, 'paused');
    await settled();
    expect(onRest).not.toHaveBeenCalled();
    answers[0]?.({ watched: false });
    await settled();

    expect(onRest).toHaveBeenCalledOnce();
  });

  it('is told of when the server took nothing', async () => {
    const { report, save, onRest } = await castFilm();
    save.mockRejectedValueOnce(new Error('offline'));

    report(400, 'paused');
    await settled();

    expect(onRest).toHaveBeenCalledOnce();
  });

  it('is told of when this phone stops it, and is no longer the title of the TV', async () => {
    const { session, onRest } = await castFilm();
    expect(session.title()).toBe('it1');

    await session.send({ type: 'stop' });
    await settled();

    expect(onRest).toHaveBeenCalledOnce();
    expect(session.title()).toBeNull();
  });
});
