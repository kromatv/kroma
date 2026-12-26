import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() =>
  vi.fn(async (_cmd: string, _args: { channel: string }) => null as string | null),
);
const relaunch = vi.hoisted(() => vi.fn(async () => undefined));
const session = vi.hoisted(() => ({
  current: null as { serverUrl?: string } | null,
  servers: [] as { url: string }[],
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke }));
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch }));
vi.mock('@kromatv/client/accounts', () => ({
  createAccountStorage: () => ({
    loadSession: () => session.current,
    loadServers: () => session.servers,
  }),
  normalizeServerUrl: (url: string) => url.replace(/\/+$/, ''),
}));

import { startUpdater } from './updater';

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const health = (updateChannel?: string) =>
  JSON.stringify({
    status: 'ok',
    version: '0.1.40',
    ffprobe: true,
    libraries: 1,
    items: 1,
    shows: 1,
    updateChannel,
  });

beforeEach(() => {
  session.current = null;
  session.servers = [];
  invoke.mockResolvedValue(null);
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const launch = () => {
  startUpdater();
  return vi.advanceTimersByTimeAsync(0);
};

describe('on launch', () => {
  it('asks straight away rather than waiting for the first interval', async () => {
    await launch();
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('does nothing when the build is already current', async () => {
    invoke.mockResolvedValue(null);
    await launch();
    expect(relaunch).not.toHaveBeenCalled();
  });
});

describe('the channel', () => {
  it('follows stable for an app signed into no server', async () => {
    await launch();

    expect(invoke).toHaveBeenCalledWith('update_install', { channel: 'Stable' });
  });

  it('follows the channel of the server it is signed into', async () => {
    session.current = { serverUrl: 'http://nas.local:4040/' };
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(health('Canary')));

    await launch();

    expect(fetch).toHaveBeenCalledWith('http://nas.local:4040/api/health', expect.anything());
    expect(invoke).toHaveBeenCalledWith('update_install', { channel: 'Canary' });
  });

  it('follows the server it last used while no profile is signed in', async () => {
    session.servers = [{ url: 'http://nas.local:4040' }];
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(health('Canary')));

    await launch();

    expect(invoke).toHaveBeenCalledWith('update_install', { channel: 'Canary' });
  });

  it('falls back to stable when the server cannot be reached', async () => {
    session.current = { serverUrl: 'http://nas.local:4040' };
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    await launch();

    expect(invoke).toHaveBeenCalledWith('update_install', { channel: 'Stable' });
  });

  it.each([
    ['is too old to say', health(), {}],
    ['answers an error', health('Canary'), { status: 500 }],
    [
      'declares more than it may send',
      health('Canary'),
      { headers: { 'content-length': '65537' } },
    ],
    ['sends more than it may', health('Canary').padEnd(65_537), {}],
  ])('falls back to stable for a server that %s', async (_, body, init) => {
    session.current = { serverUrl: 'http://nas.local:4040' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, init));

    await launch();

    expect(invoke).toHaveBeenCalledWith('update_install', { channel: 'Stable' });
  });
});

describe('when a newer build exists', () => {
  it('relaunches once the install answered its version', async () => {
    invoke.mockResolvedValue('0.1.40');

    await launch();

    expect(relaunch).toHaveBeenCalledOnce();
  });

  it('does not relaunch when the install fails', async () => {
    invoke.mockRejectedValue(new Error('disk full'));
    await launch();
    expect(relaunch).not.toHaveBeenCalled();
  });
});

describe('when something goes wrong', () => {
  it('survives being offline', async () => {
    invoke.mockRejectedValue(new Error('network error'));
    expect(() => startUpdater()).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(relaunch).not.toHaveBeenCalled();
  });

  it('survives a browser dev run with no Tauri context', async () => {
    invoke.mockRejectedValue(new ReferenceError('__TAURI_INTERNALS__ is not defined'));
    await launch();
    expect(relaunch).not.toHaveBeenCalled();
  });

  it('keeps checking after a failure', async () => {
    invoke.mockRejectedValueOnce(new Error('offline'));
    await launch();
    expect(invoke).toHaveBeenCalledOnce();

    invoke.mockResolvedValue(null);
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(invoke).toHaveBeenCalledTimes(2);
  });
});

describe('while the app keeps running', () => {
  it('checks again every six hours', async () => {
    await launch();
    expect(invoke).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(invoke).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it('does not check before the interval is up', async () => {
    startUpdater();
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS - 1000);
    expect(invoke).toHaveBeenCalledOnce();
  });
});
