// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryCaches } from './cache-storage.fixture';
import { isMissingPart, noteBuild, orStartAgain, startAgain, waitForServer } from './start-again';

const reload = vi.fn();
const offline = () => Promise.reject(new TypeError('Failed to fetch'));
const answering = async () => new Response('newest');
const wait = () => waitForServer(new AbortController().signal);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('caches', memoryCaches());
  vi.stubGlobal('fetch', answering);
  vi.stubGlobal('location', { href: 'https://kroma.test/lights', reload });
});

describe('isMissingPart', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://kroma.test/assets/films-DXQwrN_7.js',
    'error loading dynamically imported module: https://kroma.test/assets/films-DXQwrN_7.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/films-DXQwrN_7.css',
  ])('knows it by what each browser says: "%s"', (message) => {
    expect(isMissingPart(new TypeError(message))).toBe(true);
  });

  it('takes no other fault for one', () => {
    expect(isMissingPart(new TypeError('Failed to fetch'))).toBe(false);
    expect(isMissingPart('Importing a module script failed.')).toBe(false);
  });
});

describe('startAgain', () => {
  it('forgets the kept build before it reloads', async () => {
    const caches = memoryCaches();
    vi.stubGlobal('caches', caches);
    await (await caches.open('kroma-shell')).put('/', new Response('old'));

    await startAgain();

    expect(await caches.paths('kroma-shell')).toEqual([]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads in a browser that keeps nothing', async () => {
    vi.stubGlobal('caches', undefined);

    await startAgain();

    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('waitForServer', () => {
  it('waits for a server that is away, or that answers with a fault', async () => {
    vi.stubGlobal('fetch', offline);
    const answered = vi.fn();
    void wait().then(answered);

    await vi.advanceTimersByTimeAsync(1500);
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(answered).not.toHaveBeenCalled();

    vi.stubGlobal('fetch', answering);
    await vi.advanceTimersByTimeAsync(1000);
    expect(answered).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('says to try once, and not again in the same minute, when the server answers', async () => {
    const first = await wait();
    await startAgain();
    const second = await wait();
    vi.advanceTimersByTime(60_000);
    const later = await wait();

    expect([first, second, later]).toEqual([true, false, true]);
  });

  it('says to try again at once when the tab came back on another build', async () => {
    noteBuild('0.1.41+1');
    await startAgain();
    noteBuild('0.1.41+1');
    const onTheSame = await wait();
    noteBuild('0.1.41+2');

    expect(onTheSame).toBe(false);
    expect(await wait()).toBe(true);
  });

  it('never says to try where the browser remembers nothing, or it would go on for ever', async () => {
    vi.stubGlobal('sessionStorage', undefined);

    expect(await wait()).toBe(false);
  });

  it('stops asking once the wait is over', async () => {
    const ask = vi.fn(offline);
    vi.stubGlobal('fetch', ask);
    const leave = new AbortController();
    void waitForServer(leave.signal);
    await vi.advanceTimersByTimeAsync(1500);
    const before = ask.mock.calls.length;

    leave.abort();
    await vi.advanceTimersByTimeAsync(5000);

    expect(ask.mock.calls.length - before).toBeLessThanOrEqual(1);
  });
});

describe('orStartAgain', () => {
  const PART = new TypeError('Importing a module script failed.');

  it('starts the app again and leaves what waits for the part waiting', async () => {
    const settled = vi.fn();
    void orStartAgain(PART).then(settled, settled);

    await vi.advanceTimersByTimeAsync(0);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(settled).not.toHaveBeenCalled();
  });

  it('fails when it did so a moment ago, and for any other error', async () => {
    const other = new Error('the page broke');
    await startAgain();

    await expect(orStartAgain(PART)).rejects.toBe(PART);
    await expect(orStartAgain(other)).rejects.toBe(other);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing to another page opened while the server was away', async () => {
    vi.stubGlobal('fetch', offline);
    const failed = vi.fn();
    void orStartAgain(PART).catch(failed);
    await vi.advanceTimersByTimeAsync(500);

    vi.stubGlobal('location', { href: 'https://kroma.test/movies', reload });
    vi.stubGlobal('fetch', answering);
    await vi.advanceTimersByTimeAsync(1000);

    expect(failed).toHaveBeenCalledExactlyOnceWith(PART);
    expect(reload).not.toHaveBeenCalled();
  });
});
