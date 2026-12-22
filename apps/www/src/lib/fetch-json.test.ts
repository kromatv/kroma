import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fetchJson } from './fetch-json';

const URL = 'https://stats.kroma.tv/v1/stats';
const schema = z.object({ n: z.number() });

afterEach(() => vi.unstubAllGlobals());

function answering(body: string, status = 200) {
  const fetched = vi.fn<typeof fetch>(async () => new Response(body, { status }));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('fetchJson', () => {
  it('gives what the service published, read through the schema', async () => {
    answering('{"n":3,"extra":true}');

    expect(await fetchJson(URL, { schema })).toEqual({ n: 3 });
  });

  it('sends a body as JSON', async () => {
    const fetched = answering('{"n":3}');

    await fetchJson(URL, { schema, body: { plan: 'plus-home' } });

    expect(fetched.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plan":"plus-home"}',
    });
  });

  it('refuses a status that is not a success', async () => {
    answering('{"n":3}', 503);

    await expect(fetchJson(URL, { schema })).rejects.toThrow('answered 503');
  });

  it('refuses an answer too long to parse', async () => {
    answering(`{"n":3,"pad":"${'x'.repeat(512 * 1024)}"}`);

    await expect(fetchJson(URL, { schema })).rejects.toThrow('too much');
  });

  it('refuses an answer the schema does not know', async () => {
    answering('{"n":"three"}');

    await expect(fetchJson(URL, { schema })).rejects.toThrow();
  });

  it('gives up when the page that asked is left', async () => {
    const fetched = answering('{"n":3}');
    const abort = new AbortController();

    await fetchJson(URL, { schema, signal: abort.signal });
    abort.abort();

    expect(fetched.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });
});
