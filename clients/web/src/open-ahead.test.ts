// @vitest-environment jsdom
import { saveLocalePref } from '@kromatv/client';
import { saveSession } from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { viewer } from '#web/shared/lib/providers/viewer-ids.fixture';

const PAGE_FILES = {
  boot: ['/assets/boot-0.js', '/assets/index.js'],
  later: ['/assets/home.js'],
  ahead: {
    scripts: ['/assets/login.js'],
    words: { en: ['/assets/en.js'], fr: ['/assets/fr.js'] },
  },
};

const server = vi.fn<typeof fetch>(async () => Response.json([]));
const decode = vi.fn(async () => undefined);

async function openAt(path: string) {
  history.replaceState(null, '', path);
  vi.resetModules();
  await import('./open-ahead');
}

const links = () => [...document.head.querySelectorAll('link')];
const asked = () => links().map((link) => [link.getAttribute('href'), link.fetchPriority]);
const pictureRules = () =>
  [...document.head.querySelectorAll('style')].find((rules) =>
    rules.textContent.includes('/api/images/splash/7'),
  );

beforeEach(() => {
  server.mockClear();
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
  pictureRules()?.remove();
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
    expect(asked()).toEqual([
      ['/assets/boot-0.js', 'high'],
      ['/assets/index.js', 'high'],
      ['/assets/home.js', 'low'],
    ]);
  });
});
