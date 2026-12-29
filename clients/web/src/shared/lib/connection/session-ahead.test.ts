// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { askOnceSignedIn } from './session-ahead';

const PATHS = ['/api/home?view=card', '/api/continue'];

const server = vi.fn<typeof fetch>(async () => Response.json([]));

beforeEach(() => {
  window.kromaAnswers = undefined;
  server.mockClear();
  vi.stubGlobal('fetch', server);
});

it('asks for every path under the bearer the session names', async () => {
  const session = Response.json({ token: 'bearer-1', mediaTicket: 'ticket' });
  const language = { 'Accept-Language': 'fr' };

  await askOnceSignedIn(Promise.resolve(session), () => PATHS, { headers: language });

  const headers = { ...language, Authorization: 'Bearer bearer-1' };
  expect(server.mock.calls).toEqual(PATHS.map((path) => [location.origin + path, { headers }]));
});

it('reads what to ask for in the answer that opens the session', async () => {
  const asksOf = vi.fn(() => []);

  await askOnceSignedIn(Promise.resolve(Response.json({ token: 'bearer-1' })), asksOf);

  expect(asksOf).toHaveBeenCalledWith('{"token":"bearer-1"}');
});

it('leaves the answer that opens the session to the app', async () => {
  const session = Response.json({ token: 'bearer-1' });

  await askOnceSignedIn(Promise.resolve(session), () => PATHS);

  expect(await session.json()).toEqual({ token: 'bearer-1' });
});

it.each([
  ['refused', null],
  ['one that names no bearer', Response.json({ locked: true })],
])('asks for nothing when the session is %s', async (_, session) => {
  await askOnceSignedIn(Promise.resolve(session), () => PATHS);

  expect(server).not.toHaveBeenCalled();
});
