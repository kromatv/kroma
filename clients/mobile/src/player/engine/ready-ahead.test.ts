// @vitest-environment jsdom

import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { getReady } from '../ahead/got-ready';
import {
  CLIENT,
  ITEM,
  playFor,
  player,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';

const FRENCH = 1;
const FROM_900 = 'hls://itm_1@900';

const begins = (second: string) => ({ ok: true, headers: { get: () => second } });

let server: Mock;

const opened = () =>
  player().replaceAsync.mock.calls.flatMap(([source]) => (source ? [source] : []));

const open = () => renderHook(() => useFixtureEngine(CLIENT, ITEM, 900, undefined, FRENCH));

beforeEach(() => {
  resetEngineFixture();
  server = vi.fn().mockResolvedValue(begins('898'));
  vi.stubGlobal('fetch', server);
});

describe('resuming a title the server got ready', () => {
  it('opens it while its start is asked for, and tells the time by that start', async () => {
    await getReady(FROM_900);
    const start = deferred<ReturnType<typeof begins>>();
    server.mockReturnValue(start.promise);
    const { result } = open();
    await waitFor(() => expect(opened()).toHaveLength(1));
    const early = result.current.cur;

    await act(async () => start.resolve(begins('898')));
    const settled = result.current.cur;
    await reachReady();
    await playFor(3);

    expect(early).toBe(900);
    expect(settled).toBe(898);
    expect(result.current.cur).toBe(901);
  });

  it('waits for the start of one the server was not asked for', async () => {
    const start = deferred<ReturnType<typeof begins>>();
    server.mockReturnValue(start.promise);
    open();
    await act(async () => undefined);
    const waiting = opened().length;

    await act(async () => start.resolve(begins('898')));

    expect(waiting).toBe(0);
    expect(opened()).toHaveLength(1);
  });

  it('asks the server first when the player could not open it, before it gives up its sound', async () => {
    const masters = vi.spyOn(CLIENT.media, 'hlsMasterUrl');
    await getReady(FROM_900);
    open();
    await waitFor(() => expect(opened()).toHaveLength(1));

    act(() => player().emit('statusChange', { status: 'error', error: new Error('busy') }));
    await waitFor(() => expect(opened()).toHaveLength(2));

    expect(masters.mock.calls.map(([, aac]) => aac)).toEqual([false, false]);
  });

  it('forgets a start that comes after the viewer went elsewhere', async () => {
    await getReady(FROM_900);
    const late = deferred<ReturnType<typeof begins>>();
    server.mockReturnValueOnce(late.promise).mockResolvedValue(begins('5000'));
    const { result } = open();
    await waitFor(() => expect(opened()).toHaveLength(1));

    await act(async () => result.current.seekTo(5000));
    await act(async () => late.resolve(begins('898')));

    expect(result.current.positionSec()).toBe(5000);
  });
});
