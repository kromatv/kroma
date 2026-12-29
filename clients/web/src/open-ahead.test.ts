// @vitest-environment jsdom
import { saveLocalePref } from '@kromatv/client';
import { saveSession } from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { viewer } from '#web/shared/lib/providers/viewer-ids.fixture';

const PAGE_FILES = {
  boot: ['/assets/boot-0.js', '/assets/index.js'],
  later: ['/assets/home.js'],
  sheet: '/assets/kit.css',
  ahead: {
    scripts: ['/assets/login.js'],
    words: { en: ['/assets/en.js'], fr: ['/assets/fr.js'] },
  },
};

const showLook = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('#web/shared/lib/look/show-look', () => ({ showLook }));

const SMALL_COPY = 'data:image/webp;base64,AAAA';

const server = vi.fn<typeof fetch>(async () => Response.json([]));
const decode = vi.fn(async () => undefined);

async function openAt(path: string) {
  history.replaceState(null, '', path);
  vi.resetModules();
  await import('./open-ahead');
}

const links = () => [...document.head.querySelectorAll('link')];
const asked = () => links().map((link) => [link.getAttribute('href'), link.fetchPriority]);
const rulesDrawing = (src: string) =>
  [...document.head.querySelectorAll('style')].find((rules) => rules.textContent.includes(src));
const pictureRules = () => rulesDrawing('/api/images/splash/7');

function writeInPage(content: string, draw?: string) {
  const tag = Object.assign(document.createElement('meta'), { name: 'opening', content });
  if (draw) {
    tag.dataset.draw = draw;
  }
  document.head.append(tag);
}

beforeEach(() => {
  server.mockClear();
  showLook.mockClear();
  decode.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('PAGE_FILES', PAGE_FILES);
  vi.stubGlobal('fetch', server);
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-CH', 'en']);
  vi.spyOn(crypto, 'getRandomValues').mockReturnValue(Uint32Array.of(7));
  Object.assign(HTMLImageElement.prototype, { decode });
});

afterEach(() => {
  window.dispatchEvent(new Event('load'));
  links().forEach((link) => link.remove());
  document.querySelector('meta[name="opening"]')?.remove();
  [SMALL_COPY, '/api/images/splash/'].forEach((src) => rulesDrawing(src)?.remove());
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  history.replaceState(null, '', '/');
});

describe('a visitor with no account', () => {
  it.each(['/', '/login?redirect=%2F'])(
    'asks for the picture before the app at %s',
    async (path) => {
      await openAt(path);

      expect(asked()).toEqual([
        [expect.stringMatching(/^\/api\/images\/splash\/7\?w=\d+$/), 'high'],
        ['/assets/boot-0.js', 'high'],
        ['/assets/index.js', 'high'],
      ]);
    },
  );

  it('asks in their language for what the sign-in page reads, under the draw of the picture', async () => {
    await openAt('/login');

    const headers = { 'Accept-Language': 'fr' };
    expect(server.mock.calls).toEqual([
      [`${location.origin}/api/splash?draw=7`, { headers }],
      [`${location.origin}/api/auth/config`, { headers }],
    ]);
  });

  it('asks for the sign-in page and its words once the document has loaded', async () => {
    await openAt('/login');

    window.dispatchEvent(new Event('load'));

    expect(asked().slice(3)).toEqual([
      ['/assets/login.js', 'auto'],
      ['/assets/fr.js', 'auto'],
    ]);
  });

  it('asks for eight files of the sign-in page at a time', async () => {
    const scripts = Array.from({ length: 10 }, (_, at) => `/assets/login-${at}.js`);
    vi.stubGlobal('PAGE_FILES', { ...PAGE_FILES, ahead: { scripts, words: {} } });
    await openAt('/login');

    window.dispatchEvent(new Event('load'));
    const atOnce = asked().slice(3);

    expect(atOnce).toEqual(scripts.slice(0, 8).map((file) => [file, 'auto']));
    await vi.waitFor(() => expect(asked().slice(3)).toEqual(scripts.map((file) => [file, 'auto'])));
  });

  it('draws the small copy written in the page at once, then the picture it is a copy of', async () => {
    const show = vi.fn<() => void>();
    decode.mockReturnValue(
      new Promise((resolve) => show.mockImplementation(() => resolve(undefined))),
    );
    writeInPage(SMALL_COPY, '42');

    await openAt('/login');
    const atOnce = [SMALL_COPY, '/api/images/splash/42'].map((src) => Boolean(rulesDrawing(src)));
    show();

    expect(atOnce).toEqual([true, false]);
    await vi.waitFor(() => expect(rulesDrawing('/api/images/splash/42')).toBeDefined());
    expect(server.mock.calls[0]?.[0]).toBe(`${location.origin}/api/splash?draw=42`);
  });

  it('draws a number of its own in a page whose place for a copy is empty', async () => {
    writeInPage('');

    await openAt('/login');

    expect(server.mock.calls[0]?.[0]).toBe(`${location.origin}/api/splash?draw=7`);
    await vi.waitFor(() => expect(pictureRules()).toBeDefined());
  });

  it('draws the picture behind the lockup once it can be shown', async () => {
    const show = vi.fn<() => void>();
    decode.mockReturnValue(
      new Promise((resolve) => show.mockImplementation(() => resolve(undefined))),
    );

    await openAt('/login');
    const before = pictureRules();
    show();

    expect(before).toBeUndefined();
    await vi.waitFor(() => expect(pictureRules()).toBeDefined());
  });

  it('keeps the bare lockup when there is no picture', async () => {
    decode.mockRejectedValue(new DOMException('no picture', 'EncodingError'));

    await openAt('/login');
    await new Promise((resolve) => setTimeout(resolve));

    expect(pictureRules()).toBeUndefined();
  });

  it('asks in the language chosen on the device before those of the browser', async () => {
    saveLocalePref('en');

    await openAt('/login');
    window.dispatchEvent(new Event('load'));

    expect(server.mock.calls[0]?.[1]).toEqual({ headers: { 'Accept-Language': 'en' } });
    expect(asked().at(-1)).toEqual(['/assets/en.js', 'auto']);
  });

  it('asks in no language the app is not written in', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tlh']);

    await openAt('/login');
    window.dispatchEvent(new Event('load'));

    expect(server.mock.calls[0]?.[1]).toEqual({ headers: undefined });
    expect(asked().at(-1)).toEqual(['/assets/login.js', 'auto']);
  });
});

describe('anybody else', () => {
  it.each([
    ['somebody signed in', '/', 'ada'],
    ['a visitor of another page', '/join/abc', null],
  ])('asks for the app and the home alone: %s', async (_, path, account) => {
    if (account) {
      saveSession({ accessToken: 'access-1', user: viewer(account) });
    }

    await openAt(path);

    expect(server).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(asked()).toHaveLength(4));
    expect(asked().map(([href, priority]) => [href, priority || 'auto'])).toEqual([
      ['/assets/kit.css', 'auto'],
      ['/assets/boot-0.js', 'high'],
      ['/assets/index.js', 'high'],
      ['/assets/home.js', 'low'],
    ]);
  });

  it('opens on the page as this browser last saw it', async () => {
    saveSession({ accessToken: 'access-1', user: viewer('ada') });

    await openAt('/movies');

    expect(showLook).toHaveBeenCalledExactlyOnceWith('/assets/kit.css');
  });

  it('shows no page to a visitor who is about to sign in', async () => {
    await openAt('/');

    expect(showLook).not.toHaveBeenCalled();
  });
});
