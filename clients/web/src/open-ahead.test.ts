// @vitest-environment jsdom
import { saveLocalePref } from '@kromatv/client';
import { saveSession } from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepAsks } from '#web/shared/lib/connection/kept-asks';
import { viewer } from '#web/shared/lib/providers/viewer-ids.fixture';

const PAGE_FILES = {
  boot: ['/assets/boot-0.js', '/assets/index.js'],
  later: ['/assets/home.js', '/assets/toolbar.js'],
  sheet: '/assets/kit.css',
  ahead: {
    signIn: {
      scripts: ['/assets/login.js'],
      words: { en: ['/assets/en.js'], fr: ['/assets/fr.js'] },
    },
    home: {
      scripts: ['/assets/home.js', '/assets/hero.js'],
      words: { en: ['/assets/en-home.js'], fr: ['/assets/fr-home.js'] },
    },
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
  window.kromaAnswers = undefined;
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
    const signIn = { scripts, words: {} };
    vi.stubGlobal('PAGE_FILES', { ...PAGE_FILES, ahead: { ...PAGE_FILES.ahead, signIn } });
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
    { who: 'somebody signed in', path: '/', account: 'ada', code: ['/assets/hero.js'] },
    { who: 'somebody signed in, elsewhere', path: '/movies', account: 'ada', code: [] },
    { who: 'a visitor of another page', path: '/join/abc', account: null, code: [] },
  ])(
    'asks for the app, its words and the code of the home when it opens on it: $who',
    async ({ path, account, code }) => {
      if (account) {
        saveSession({ accessToken: 'access-1', user: viewer(account) });
      }

      await openAt(path);

      await vi.waitFor(() => expect(asked()).toHaveLength(6 + code.length));
      expect(asked().map(([href, priority]) => [href, priority || 'auto'])).toEqual([
        ['/assets/kit.css', 'auto'],
        ['/assets/boot-0.js', 'high'],
        ['/assets/index.js', 'high'],
        ...['/assets/home.js', '/assets/toolbar.js', ...code, '/assets/fr-home.js'].map((href) => [
          href,
          'low',
        ]),
      ]);
    },
  );

  it('asks for no words the app has not got', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tlh']);

    await openAt('/join/abc');

    await vi.waitFor(() => expect(asked()).toHaveLength(5));
    expect(asked().at(-1)?.[0]).toBe('/assets/toolbar.js');
  });

  it.each([
    ['/', ['/api/auth/token', '/api/home', '/api/continue']],
    ['/movies', ['/api/auth/token']],
  ])('opens the session kept on the device, then asks for what %s draws', async (path, paths) => {
    saveSession({ accessToken: 'access-1', user: viewer('ada') });
    server.mockImplementation(async () => Response.json({ token: 'bearer-1' }));

    await openAt(path);

    await vi.waitFor(() => expect(server).toHaveBeenCalledTimes(paths.length));
    const [first] = server.mock.calls;
    expect([...(window.kromaAnswers?.keys() ?? [])].map((href) => new URL(href).pathname)).toEqual(
      paths,
    );
    expect(first?.[1]).toEqual({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Language': 'fr' },
      body: JSON.stringify({ accessToken: 'access-1' }),
    });
  });

  it('asks at once for what a page of the console asked last time, for eight seconds', async () => {
    saveSession({ accessToken: 'access-1', user: viewer('ada') });
    keepAsks('/admin/users', ['/api/admin/users', '/api/invites']);
    server.mockImplementation(async () => Response.json({ token: 'bearer-1' }));
    const wait = vi.spyOn(globalThis, 'setTimeout');

    await openAt('/admin/users');

    await vi.waitFor(() => expect(server).toHaveBeenCalledTimes(3));
    const [, users, invites] = server.mock.calls;
    const headers = { 'Accept-Language': 'fr', Authorization: 'Bearer bearer-1' };
    expect([users, invites]).toEqual([
      [`${location.origin}/api/admin/users`, { headers }],
      [`${location.origin}/api/invites`, { headers }],
    ]);
    expect(wait.mock.calls.filter(([, ms]) => ms === 8000)).toHaveLength(2);
  });

  it('opens no session for a visitor who has none', async () => {
    await openAt('/join/abc');

    expect(server).not.toHaveBeenCalled();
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
