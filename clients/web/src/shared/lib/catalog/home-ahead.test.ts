// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { askHomeAhead } from './home-ahead';

const LAYOUTS = 'hero%2Cspotlight%2Ccollection%2Cranked%2Cwide';
const HERE = `utcOffset=${0 - new Date().getTimezoneOffset()}`;

const server = vi.fn<typeof fetch>(async () => Response.json([]));

beforeEach(() => {
  window.kromaAnswers = undefined;
  server.mockClear();
  vi.stubGlobal('fetch', server);
});

it('asks for the home and what was started, for the reader the session names', async () => {
  const session = Response.json({ token: 'bearer-1', mediaTicket: 'ticket' });

  await askHomeAhead(Promise.resolve(session), { 'Accept-Language': 'fr' });

  const headers = { 'Accept-Language': 'fr', Authorization: 'Bearer bearer-1' };
  expect(server.mock.calls).toEqual([
    [`${location.origin}/api/home?view=card&layouts=${LAYOUTS}&${HERE}`, { headers }],
    [`${location.origin}/api/continue`, { headers }],
  ]);
});

it('leaves the answer that opens the session to the app', async () => {
  const session = Response.json({ token: 'bearer-1' });

  await askHomeAhead(Promise.resolve(session));

  expect(await session.json()).toEqual({ token: 'bearer-1' });
});

it.each([
  ['refused', null],
  ['one that names no bearer', Response.json({ locked: true })],
])('asks for nothing when the session is %s', async (_, session) => {
  await askHomeAhead(Promise.resolve(session));

  expect(server).not.toHaveBeenCalled();
});
