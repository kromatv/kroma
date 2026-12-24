import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { KromaSchemaError } from './api-error';
import { createHeldLists } from './held-lists';
import { createRoute } from './route';
import { createTransport, type TransportConfig } from './transport';

const HOME = 'http://192.168.1.4:4040';

function sending(over: Partial<TransportConfig> = {}, status = 200) {
  const sent: { url: string; init: RequestInit }[] = [];
  const route = createRoute('http://kroma.test');
  const transport = createTransport({
    route,
    fetchFn: async (input, init = {}) => {
      sent.push({ url: new Request(input).url, init });
      return new Response('{}', { status });
    },
    token: () => 'tok',
    locale: () => 'fr',
    refresh: async () => undefined,
    mediaTicket: () => undefined,
    setMediaTicket: () => undefined,
    held: createHeldLists(),
    ...over,
  });
  return { transport, route, sent };
}

describe('where a request goes', () => {
  it('follows the direct route while one is in use', async () => {
    const { transport, route, sent } = sending();
    route.useDirect(HOME);

    await transport.send('/home', {});

    expect(sent[0]?.url).toBe(`${HOME}/api/home`);
  });

  it('stays on the configured base when the call asks for it', async () => {
    const { transport, route, sent } = sending();
    route.useDirect(HOME);

    await transport.send('/server/direct', {}, { canonical: true });

    expect(sent[0]?.url).toBe('http://kroma.test/api/server/direct');
  });

  it('is sent again to the configured base only when that changes nothing', async () => {
    const urls: string[] = [];
    const { transport, route } = sending({
      fetchFn: async (input) => {
        urls.push(new Request(input).url);
        throw new TypeError('network');
      },
    });
    route.useDirect(HOME);

    await expect(transport.send('/watched', { method: 'POST' })).rejects.toThrow('network');

    expect(urls).toEqual([`${HOME}/api/watched`]);
  });
});

describe('what stops a request', () => {
  it('is the signal of the context when the call named none', async () => {
    const { signal } = new AbortController();
    const { transport, sent } = sending({ signal });

    await transport.send('/home', {});

    expect(sent[0]?.init.signal).toBe(signal);
  });

  it('is its own signal when the call named one', async () => {
    const own = new AbortController().signal;
    const { transport, sent } = sending({ signal: new AbortController().signal });

    await transport.send('/home', { signal: own });

    expect(sent[0]?.init.signal).toBe(own);
  });
});

it('hands back an answer that is not a success, for a call whose status is the answer', async () => {
  const { transport } = sending({}, 202);
  const refused = sending({}, 404);

  const [waiting, missing] = [
    await transport.send('/storyboard', {}),
    await refused.transport.send('/storyboard', {}),
  ];

  expect([waiting.status, missing.status]).toEqual([202, 404]);
});

describe('an answer read under hold', () => {
  const list = { target: '/movies', response: z.string().array(), options: { hold: true } };

  it('is the same array while the server has nothing newer', async () => {
    const answers = [
      new Response('["m1"]', { headers: { ETag: '"a"' } }),
      new Response(null, { status: 304 }),
    ];
    const { transport } = sending({ fetchFn: async () => answers.shift() ?? Response.error() });

    const first = await transport.decoded(list, {});
    const again = await transport.decoded(list, {});

    expect(first).toEqual(['m1']);
    expect(again).toBe(first);
  });

  it('is refused when an entry does not fit', async () => {
    const { transport } = sending({ fetchFn: async () => new Response('[1]') });

    await expect(transport.decoded(list, {})).rejects.toThrow(KromaSchemaError);
  });

  it('is read in full every time when it is no list', async () => {
    const { transport } = sending({
      fetchFn: async () => new Response('{"id":"m1"}', { headers: { ETag: '"a"' } }),
    });
    const film = { ...list, response: z.object({ id: z.string() }) };

    const first = await transport.decoded(film, {});
    const again = await transport.decoded(film, {});

    expect(again).toEqual({ id: 'm1' });
    expect(again).not.toBe(first);
  });
});

it('says which request failed, and how', async () => {
  const { transport } = sending({}, 500);

  await expect(transport.checked('/home', {})).rejects.toThrow('GET /home failed (500)');
  await expect(transport.checked('/home', { method: 'PUT' })).rejects.toThrow(
    'PUT /home failed (500)',
  );
});

it('sends no locale and no bearer when it has none', async () => {
  const { transport, sent } = sending({ token: () => undefined, locale: () => undefined });

  await transport.send('/home', { headers: { 'x-one': '1' } });

  expect([...new Headers(sent[0]?.init.headers).keys()]).toEqual(['x-one']);
});

describe('a request made while the sign-in is under way', () => {
  it('waits for the bearer instead of going out without one', async () => {
    let bearer: string | undefined;
    let signedIn: (() => void) | undefined;
    const signIn = new Promise<void>((resolve) => {
      signedIn = resolve;
    });
    const { transport, sent } = sending({ token: () => bearer, opening: () => signIn });

    const answer = transport.send('/home', {});
    const before = sent.length;
    bearer = 'tok';
    signedIn?.();
    await answer;

    expect(before).toBe(0);
    expect(new Headers(sent[0]?.init.headers).get('Authorization')).toBe('Bearer tok');
  });

  it('goes out at once when it needs no bearer, as the sign-in itself does', async () => {
    const { transport, sent } = sending({
      token: () => undefined,
      opening: () => new Promise(() => undefined),
    });

    await transport.send('/auth/token', { method: 'POST' }, { auth: 'public' });

    expect(sent).toHaveLength(1);
  });

  it('goes out at once with the bearer it has', async () => {
    const { transport, sent } = sending({ opening: () => new Promise(() => undefined) });

    await transport.send('/home', {});

    expect(sent).toHaveLength(1);
  });
});
