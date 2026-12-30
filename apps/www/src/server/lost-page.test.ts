import { expect, it } from 'vitest';
import { type Assets, lostPage } from './lost-page.ts';

const built = (...pages: string[]): Assets => ({
  fetch: ({ url }) => {
    const { pathname } = new URL(url);
    const headers = { 'cache-control': 'public, max-age=0, must-revalidate' };
    return Promise.resolve(
      pages.includes(pathname)
        ? new Response(`the page at ${pathname}`, { headers })
        : new Response(null, { status: 404 }),
    );
  },
});

const asked = (path: string, method = 'GET') => new Request(`https://kroma.tv${path}`, { method });

it.each([
  ['/nothing/here', '/404'],
  ['/fr/nothing', '/fr/404'],
  ['/zh-Hans', '/zh-Hans/404'],
  ['/en/nothing', '/404'],
  ['/french', '/404'],
])('answers %s with %s and a real 404', async (path, page) => {
  const res = await lostPage(asked(path), built('/404', '/fr/404', '/zh-Hans/404'));

  expect(res?.status).toBe(404);
  expect(await res?.text()).toBe(`the page at ${page}`);
  expect(res?.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
});

it('answers a form sent nowhere like any other lost address', async () => {
  const res = await lostPage(asked('/wp-login.php', 'POST'), built('/404'));

  expect(res?.status).toBe(404);
});

it('has nothing to say on a site that is not built', async () => {
  expect(await lostPage(asked('/download'), built())).toBeNull();
});
