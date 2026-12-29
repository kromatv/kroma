// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepAppHere, registerWorker, startNewest } from './app-worker';
import { memoryCaches } from './cache-storage.fixture';

const reload = vi.fn();
let listen = vi.spyOn(globalThis, 'addEventListener');

interface Browser {
  readyState?: DocumentReadyState;
  known?: boolean;
}

function browser({ readyState = 'complete', known = false }: Browser = {}) {
  const worker = { scope: '/' };
  const register = vi.fn(async () => worker);
  const getRegistration = async () => (known ? worker : undefined);
  vi.stubGlobal('navigator', { serviceWorker: { register, getRegistration } });
  vi.stubGlobal('isSecureContext', true);
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(readyState);
  return { register, worker };
}

function failToLoadPart(): Event {
  const event = new Event('vite:preloadError', { cancelable: true });
  globalThis.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  listen = vi.spyOn(globalThis, 'addEventListener');
  vi.stubGlobal('caches', memoryCaches());
  vi.stubGlobal('fetch', async () => new Response('newest'));
  vi.stubGlobal('location', { reload });
});

afterEach(() => {
  for (const [type, listener] of listen.mock.calls) {
    globalThis.removeEventListener(type, listener);
  }
});

describe('registerWorker', () => {
  it('registers the worker once for the whole app', async () => {
    const { register, worker } = browser();

    expect(await registerWorker()).toBe(worker);
    expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js', { scope: '/' });
  });

  it('hands out the one that runs already', async () => {
    const { register, worker } = browser({ known: true });

    expect(await registerWorker()).toBe(worker);
    expect(register).not.toHaveBeenCalled();
  });
});

describe('keepAppHere', () => {
  it('registers the worker on a page that has loaded', async () => {
    const { register } = browser();

    keepAppHere();

    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(1));
  });

  it('goes on without a worker where the browser refuses it', async () => {
    const { register } = browser();
    register.mockRejectedValue(new Error('denied'));

    keepAppHere();
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(1));

    expect(failToLoadPart().defaultPrevented).toBe(true);
  });

  it('leaves the line to a page that is still loading', async () => {
    const { register } = browser({ readyState: 'interactive' });

    keepAppHere();
    await Promise.resolve();
    const before = register.mock.calls.length;
    globalThis.dispatchEvent(new Event('load'));

    expect(before).toBe(0);
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(1));
  });

  it('asks for no worker where the browser has none', () => {
    const { register } = browser();
    vi.stubGlobal('isSecureContext', false);

    keepAppHere();

    expect(listen.mock.calls.map(([type]) => type)).toEqual(['vite:preloadError']);
    expect(register).not.toHaveBeenCalled();
  });

  it('starts again, once, when a newer build took the place of a part of this one', async () => {
    browser();
    keepAppHere();

    const first = failToLoadPart();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    const second = failToLoadPart();

    expect(first.defaultPrevented).toBe(true);
    expect(second.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('startNewest', () => {
  it('forgets the kept build before it reloads', async () => {
    const caches = memoryCaches();
    vi.stubGlobal('caches', caches);
    await (await caches.open('kroma-shell')).put('/', new Response('old'));

    await startNewest();

    expect(await caches.paths('kroma-shell')).toEqual([]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads on the kept build when the server cannot be reached', async () => {
    const caches = memoryCaches();
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await (await caches.open('kroma-shell')).put('/', new Response('old'));

    await startNewest();

    expect(await caches.paths('kroma-shell')).toEqual(['/']);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads in a browser that keeps nothing', async () => {
    vi.stubGlobal('caches', undefined);

    await startNewest();

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
