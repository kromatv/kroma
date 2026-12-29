import { expect, it } from 'vitest';
import { load } from '#web/sw.fixture';

const ORIGIN = 'https://kroma.test';
const APP = '<script src="/assets/index-A1.js"></script>';
const HOME = { mode: 'navigate', url: `${ORIGIN}/` };

const down = () => Promise.reject(new TypeError('offline'));

async function installed() {
  const sw = load();
  sw.setFetch(async () => new Response(APP));
  await sw.fire('install', {});
  sw.fetches.length = 0;
  return sw;
}

it('opens any page of the app without a server once it is installed', async () => {
  const sw = await installed();
  sw.setFetch(down);

  const answer = await sw.ask({ mode: 'navigate', url: `${ORIGIN}/movies/ab12` });

  expect(await answer?.text()).toBe(APP);
});

it('installs without a server, for the notifications', async () => {
  const sw = load();
  sw.setFetch(down);

  await expect(sw.fire('install', {})).resolves.toBeUndefined();
});

it('takes the answer the browser already asked for instead of asking twice', async () => {
  const sw = await installed();

  const answer = await sw.ask(HOME, new Response('early'));

  expect(await answer?.text()).toBe('early');
  expect(sw.fetches).toEqual([]);
});

it('opens an address the server answers only once with the answer the browser already asked for', async () => {
  const sw = await installed();
  const back = `${ORIGIN}/api/auth/sso/callback?state=s&code=c`;

  const answer = await sw.ask({ mode: 'navigate', url: back }, new Response('early'));

  expect(await answer?.text()).toBe('early');
  expect(sw.fetches).toEqual([]);
});

it('reads the files of the app from this browser', async () => {
  const sw = await installed();

  const answer = await sw.ask({ mode: 'cors', url: `${ORIGIN}/assets/index-A1.js` });

  expect(answer?.ok).toBe(true);
  expect(sw.fetches).toEqual([]);
});

it('leaves what the server answers for the account to the browser', async () => {
  const sw = await installed();

  expect(await sw.ask({ mode: 'cors', url: `${ORIGIN}/api/home` })).toBeUndefined();
});

it('sends the browser to ask by itself for a page it can neither fetch nor find here', async () => {
  const sw = load();
  sw.setFetch(down);

  const answer = await sw.ask(HOME);

  expect(answer?.headers.get('location')).toBe(`${ORIGIN}/?direct=1`);
});

it('stays out of the way of a page the browser asks for by itself', async () => {
  const sw = await installed();

  expect(await sw.ask({ mode: 'navigate', url: `${ORIGIN}/?direct=1` })).toBeUndefined();
});
