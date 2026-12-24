import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerAsset,
  answerPage,
  fetchShell,
  forgetShell,
  isAppAsset,
  isAppPage,
  keepShell,
  learnShell,
} from './app-shell';
import { memoryCaches } from './cache-storage.fixture';

const ORIGIN = 'https://kroma.test';
const FIRST = '<script src="/assets/index-A1.js"></script><link href="/assets/kit-K1.css">';
const NEXT = '<script src="/assets/index-B2.js"></script><link href="/assets/kit-K1.css">';

const page = (html: string, status = 200) => new Response(html, { status });
const never = () => new Promise<Response>(() => undefined);

let missing: string[];
let browser: ReturnType<typeof memoryCaches>;
const keptPaths = () => browser.paths('kroma-shell');

beforeEach(() => {
  missing = [];
  browser = memoryCaches(async (url) =>
    missing.some((file) => url.endsWith(file)) ? page('', 404) : page(`file ${url}`),
  );
  vi.stubGlobal('caches', browser);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('isAppPage', () => {
  it.each([
    ['/', true],
    ['/movies/ab12', true],
    ['/api/auth/callback', false],
    ['/modules/tv.kroma.notes/fe/index', false],
    ['/THIRD-PARTY-NOTICES.txt', false],
  ])('says of %s opened in a tab: %s', (path, expected) => {
    expect(isAppPage({ mode: 'navigate', url: ORIGIN + path }, ORIGIN)).toBe(expected);
  });

  it('is only what a tab opens, on this origin', () => {
    expect(isAppPage({ mode: 'cors', url: `${ORIGIN}/` }, ORIGIN)).toBe(false);
    expect(isAppPage({ mode: 'navigate', url: 'https://other.test/' }, ORIGIN)).toBe(false);
  });
});

describe('isAppAsset', () => {
  it('is a built file of this origin', () => {
    expect(isAppAsset({ url: `${ORIGIN}/assets/index-A1.js` }, ORIGIN)).toBe(true);
    expect(isAppAsset({ url: `${ORIGIN}/api/images/a.webp` }, ORIGIN)).toBe(false);
    expect(isAppAsset({ url: 'https://other.test/assets/index-A1.js' }, ORIGIN)).toBe(false);
  });
});

describe('keepShell', () => {
  it('keeps the document with every file it names', async () => {
    await keepShell(page(FIRST));

    expect(await keptPaths()).toEqual(['/assets/index-A1.js', '/assets/kit-K1.css', '/']);
  });

  it('lets go of the files a newer build no longer names', async () => {
    await keepShell(page(FIRST));

    await keepShell(page(NEXT));

    expect(await keptPaths()).toEqual(['/assets/kit-K1.css', '/', '/assets/index-B2.js']);
    expect(await (await answerPage(never())).text()).toBe(NEXT);
  });

  it('stays with the build it has when a file of the newer one cannot be had', async () => {
    await keepShell(page(FIRST));
    missing = ['/assets/index-B2.js'];

    await expect(keepShell(page(NEXT))).rejects.toThrow('missing');

    expect(await (await answerPage(never())).text()).toBe(FIRST);
  });

  it('leaves a document that names no built file alone', async () => {
    await keepShell(page('<script src="/src/main.ts"></script>'));

    expect(await keptPaths()).toEqual([]);
  });
});

describe('answerPage', () => {
  it('waits for the server when nothing is kept', async () => {
    expect(await (await answerPage(Promise.resolve(page(FIRST)))).text()).toBe(FIRST);
  });

  it('hands out the document of a server that answers at once', async () => {
    await keepShell(page(FIRST));

    expect(await (await answerPage(Promise.resolve(page(NEXT)))).text()).toBe(NEXT);
  });

  it('hands out the kept one when the server is far', async () => {
    await keepShell(page(FIRST));
    vi.useFakeTimers();

    const answer = answerPage(never());
    await vi.advanceTimersByTimeAsync(150);

    expect(await (await answer).text()).toBe(FIRST);
  });

  it.each([
    ['cannot be reached', () => Promise.reject(new TypeError('offline'))],
    ['is starting', () => Promise.resolve(page('starting', 502))],
  ])('hands out the kept one when the server %s', async (_, asked) => {
    await keepShell(page(FIRST));

    expect(await (await answerPage(asked())).text()).toBe(FIRST);
  });
});

describe('learnShell', () => {
  it('keeps the newer document for the next visit', async () => {
    await keepShell(page(FIRST));

    await learnShell(Promise.resolve(page(NEXT)));

    expect(await (await answerPage(never())).text()).toBe(NEXT);
  });

  it('forgets everything when something else than the app answers', async () => {
    await keepShell(page(FIRST));

    await learnShell(Promise.resolve(page('sign in first', 401)));

    expect(await keptPaths()).toEqual([]);
  });

  it('forgets nothing for a server in trouble', async () => {
    await keepShell(page(FIRST));

    await learnShell(Promise.resolve(page('starting', 503)));

    expect(await keptPaths()).toHaveLength(3);
  });
});

describe('fetchShell', () => {
  it('asks the server for its current document and keeps it', async () => {
    const fetch = vi.fn(async () => page(FIRST));
    vi.stubGlobal('fetch', fetch);

    await fetchShell();

    expect(fetch).toHaveBeenCalledWith('/', expect.objectContaining({ cache: 'no-cache' }));
    expect(await keptPaths()).toContain('/');
  });

  it('keeps nothing of an answer that is an error', async () => {
    vi.stubGlobal('fetch', async () => page(FIRST, 500));

    await fetchShell();

    expect(await keptPaths()).toEqual([]);
  });
});

describe('answerAsset', () => {
  it('reads a file of the kept build here and any other one from the server', async () => {
    const fetch = vi.fn(async () => page('from the server'));
    vi.stubGlobal('fetch', fetch);
    await keepShell(page(FIRST));

    const kept = await answerAsset(new Request(`${ORIGIN}/assets/index-A1.js`));
    const other = await answerAsset(new Request(`${ORIGIN}/assets/player-C3.js`));

    expect(await kept.text()).toBe(`file ${ORIGIN}/assets/index-A1.js`);
    expect(await other.text()).toBe('from the server');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it('starts from the server again once the kept build is forgotten', async () => {
  await keepShell(page(FIRST));

  await forgetShell();

  expect(await (await answerPage(Promise.resolve(page(NEXT)))).text()).toBe(NEXT);
});
