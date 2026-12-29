// @vitest-environment jsdom
import type { Health } from '@kromatv/client/media';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryCaches } from './cache-storage.fixture';
import { startNewestWhenAway } from './newest-when-away';

const MINUTE = 60_000;
const RUNS = { version: '0.1.41', build: null, commit: 'a1b2c3d', dirty: false };
const reload = vi.fn();
const page = { href: 'https://kroma.test/movies', reload };
let shown = vi.spyOn(document, 'visibilityState', 'get');
let listen = vi.spyOn(document, 'addEventListener');

const served = (commit: string): Health => ({
  status: 'ok',
  version: RUNS.version,
  commit,
  ffprobe: true,
  libraries: 1,
  items: 1,
  shows: 1,
});

function tab(state: DocumentVisibilityState) {
  shown.mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

function follow(...answers: Health[]) {
  const readHealth = vi.fn(async () => answers.at(-1) ?? served('newer'));
  for (const answer of answers.slice(0, -1)) {
    readHealth.mockResolvedValueOnce(answer);
  }
  startNewestWhenAway({ runs: RUNS, readHealth });
  return readHealth;
}

const hold = (event: Event) => event.preventDefault();

function draw(tag: string, role = '') {
  const part = document.createElement(tag);
  part.setAttribute('role', role);
  document.body.append(part);
  return part;
}

beforeEach(() => {
  vi.useFakeTimers();
  listen = vi.spyOn(document, 'addEventListener');
  shown = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.stubGlobal('caches', memoryCaches());
  vi.stubGlobal('location', page);
});

afterEach(() => {
  for (const [type, listener] of listen.mock.calls) {
    document.removeEventListener(type, listener);
  }
});

describe('startNewestWhenAway', () => {
  it('moves to the newer build a minute after the tab was left', async () => {
    follow(served('newer'));

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE - 1);
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('looks again every ten minutes while the server serves the same build', async () => {
    const readHealth = follow(served(RUNS.commit), served('newer'));

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(readHealth).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('asks nothing while the tab is looked at', async () => {
    const readHealth = follow(served('newer'));

    tab('hidden');
    tab('visible');
    await vi.advanceTimersByTimeAsync(60 * MINUTE);

    expect(readHealth).not.toHaveBeenCalled();
  });

  it('stays when the tab is looked at again before the server answers', async () => {
    const readHealth = follow().mockImplementationOnce(async () => {
      tab('visible');
      return served('newer');
    });

    tab('hidden');
    await vi.advanceTimersByTimeAsync(60 * MINUTE);

    expect(readHealth).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it('starts once for a server whose build never matches this one', async () => {
    follow(served('other'));

    tab('hidden');
    await vi.advanceTimersByTimeAsync(60 * MINUTE);

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stays where the browser would not remember that it started', async () => {
    vi.stubGlobal('sessionStorage', undefined);
    follow(served('newer'));

    tab('hidden');
    await vi.advanceTimersByTimeAsync(60 * MINUTE);

    expect(reload).not.toHaveBeenCalled();
  });

  it('tries later when the server does not answer', async () => {
    follow(served('newer')).mockRejectedValueOnce(new TypeError('Failed to fetch'));

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a film', 'video', ''],
    ['a dialog', 'div', 'dialog'],
  ])('leaves %s that is open alone', async (_, tag, role) => {
    const readHealth = follow(served('newer'));
    const open = draw(tag, role);

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(readHealth).not.toHaveBeenCalled();

    open.remove();
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves a page somebody wrote in alone, until another page is open', async () => {
    follow(served('newer'));
    const field = draw('input');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.remove();

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(reload).not.toHaveBeenCalled();

    vi.stubGlobal('location', { ...page, href: 'https://kroma.test/shows' });
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves changes that are not saved alone', async () => {
    follow(served('newer'));
    globalThis.addEventListener('beforeunload', hold);

    tab('hidden');
    await vi.advanceTimersByTimeAsync(MINUTE);
    globalThis.removeEventListener('beforeunload', hold);

    expect(reload).not.toHaveBeenCalled();
  });
});
