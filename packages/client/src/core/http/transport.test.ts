import { describe, expect, it } from 'vitest';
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
