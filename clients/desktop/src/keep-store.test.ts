// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepStore } from './keep-store';

const invoke = vi.fn((_command: string, _args: { entries: string }) => Promise.resolve());
let page: AbortController;

const copies = () => invoke.mock.calls.map(([, args]) => JSON.parse(args.entries));

beforeEach(() => {
  invoke.mockClear();
  page = new AbortController();
  const listen = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((type, listener) =>
    listen(type, listener, { signal: page.signal }),
  );
  vi.useFakeTimers();
  vi.stubGlobal('__TAURI__', { core: { invoke } });
});

afterEach(() => page.abort());

describe('keepStore', () => {
  it('copies what the page stores, and again only once it changed', () => {
    localStorage.setItem('kroma.session', 'one');

    keepStore();
    vi.advanceTimersByTime(30_000);
    localStorage.setItem('kroma.session', 'two');
    vi.advanceTimersByTime(10_000);

    expect(copies()).toEqual([{ 'kroma.session': 'one' }, { 'kroma.session': 'two' }]);
    expect(invoke).toHaveBeenCalledWith('keep_store', expect.anything());
  });

  it('copies a sign-out before the window closes', () => {
    localStorage.setItem('kroma.session', 'one');
    keepStore();

    localStorage.clear();
    dispatchEvent(new Event('pagehide'));

    expect(copies()).toEqual([{ 'kroma.session': 'one' }, {}]);
  });

  it('goes on where the copy cannot be written', async () => {
    invoke.mockRejectedValueOnce(new Error('disk full'));

    keepStore();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(invoke).toHaveBeenCalledOnce();
  });

  it('does nothing in a plain browser', () => {
    vi.stubGlobal('__TAURI__', undefined);

    keepStore();

    expect(vi.getTimerCount()).toBe(0);
  });
});
