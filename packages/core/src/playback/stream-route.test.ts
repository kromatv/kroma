// @vitest-environment jsdom
import { createRoute } from '@kromatv/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hlsRouteConfig, reopenOnLostRoute, streamAddresses } from './stream-route';

const RELAY = 'https://home.kroma.example';
const DIRECT = 'https://81.2.69.160';
const MOVED = 'https://81.2.69.161';

function onDirect() {
  const route = createRoute(RELAY);
  route.useDirect(DIRECT);
  return route;
}

function watched({ follows } = { follows: false }) {
  const route = onDirect();
  const reopen = vi.fn();
  const stop = reopenOnLostRoute(route, { follows: () => follows, reopen });
  return { route, reopen, stop };
}

const settled = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('streamAddresses', () => {
  it('asks on the route in use first, and on the canonical one behind it', () => {
    const addresses = streamAddresses(onDirect());

    expect(addresses(`${DIRECT}/api/items/i1/seg_4.m4s`)).toEqual([
      `${DIRECT}/api/items/i1/seg_4.m4s`,
      `${RELAY}/api/items/i1/seg_4.m4s`,
    ]);
  });

  it('moves a stream opened on a direct route that was left to the canonical one', () => {
    const route = onDirect();
    const addresses = streamAddresses(route);

    route.drop();

    expect(addresses(`${DIRECT}/seg_4.m4s`)).toEqual([`${RELAY}/seg_4.m4s`, `${RELAY}/seg_4.m4s`]);
  });

  it('knows every address the stream was sent to since it was opened', () => {
    const route = createRoute(RELAY);
    const addresses = streamAddresses(route);
    route.useDirect(DIRECT);
    addresses(`${RELAY}/seg_1.m4s`);

    route.useDirect(MOVED);

    expect(addresses(`${DIRECT}/seg_2.m4s`)[0]).toBe(`${MOVED}/seg_2.m4s`);
  });

  it('leaves alone what the server does not hold', () => {
    const addresses = streamAddresses(onDirect());

    expect(addresses(`${DIRECT}.example.net/seg_1`)).toEqual([`${DIRECT}.example.net/seg_1`]);
    expect(addresses('data:text/plain,x')).toEqual(['data:text/plain,x']);
  });
});

describe('hlsRouteConfig', () => {
  it('opens each request at the first address', () => {
    const xhr = new XMLHttpRequest();
    const open = vi.spyOn(xhr, 'open');
    const { xhrSetup } = hlsRouteConfig((uri) => [`https://moved.example/${uri}`, uri]);

    xhrSetup(xhr, 'seg_1');

    expect(open).toHaveBeenCalledWith('GET', 'https://moved.example/seg_1', true);
  });
});

describe('reopenOnLostRoute', () => {
  const alive = new Set<string>();
  const asked = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    alive.clear();
    asked.mockClear();
    vi.stubGlobal('fetch', async (url: string) => {
      asked(url);
      if (![...alive].some((base) => url.startsWith(base))) {
        throw new TypeError('Failed to fetch');
      }
      return { ok: true, url, json: async () => ({ status: 'ok' }) };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens the title again once its address is dead and the next one answers', async () => {
    alive.add(RELAY);
    const { route, reopen } = watched();

    route.drop();
    await settled();

    expect(reopen).toHaveBeenCalledTimes(1);
  });

  it('leaves a title alone whose address still answers', async () => {
    alive.add(RELAY).add(DIRECT);
    const { route, reopen } = watched();

    route.drop();
    await settled(10_000);

    expect(reopen).not.toHaveBeenCalled();
  });

  it('asks nothing for an engine that follows the route by itself', async () => {
    alive.add(RELAY);
    const { route, reopen } = watched({ follows: true });

    route.drop();
    await settled(10_000);

    expect(reopen).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
  });

  it('waits for an address that answers before it gives up what is buffered', async () => {
    const { route, reopen } = watched();

    route.drop();
    await settled(1999);
    alive.add(RELAY);
    expect(reopen).not.toHaveBeenCalled();
    await settled(1);

    expect(reopen).toHaveBeenCalledTimes(1);
  });

  it('opens it once for a route that changes again meanwhile, and again for a later loss', async () => {
    alive.add(MOVED);
    const { route, reopen } = watched();

    route.drop();
    route.useDirect(MOVED);
    await settled(2000);
    expect(reopen).toHaveBeenCalledTimes(1);
    alive.clear();
    alive.add(RELAY);
    route.drop();
    await settled();

    expect(reopen).toHaveBeenCalledTimes(2);
  });

  it('opens nothing once it is stopped, even while it was asking', async () => {
    alive.add(RELAY);
    const { route, reopen, stop } = watched();

    route.drop();
    stop();
    await settled();
    route.useDirect(DIRECT);
    route.drop();
    await settled();

    expect(reopen).not.toHaveBeenCalled();
  });

  it('asks nothing when only the address of the API moved', async () => {
    const route = createRoute(RELAY);
    const reopen = vi.fn();
    reopenOnLostRoute(route, { follows: () => false, reopen });

    route.useDirect('http://192.168.1.2:4040');
    await settled();

    expect(asked).not.toHaveBeenCalled();
  });
});
