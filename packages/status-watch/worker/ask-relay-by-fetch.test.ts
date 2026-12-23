import { afterEach, describe, expect, it, vi } from 'vitest';
import { askRelayByFetch } from './ask-relay-by-fetch';

const { signal } = new AbortController();

afterEach(() => {
  vi.unstubAllGlobals();
});

function answered(status: number, page: string | null = 'error code') {
  const fetched = vi.fn(() => Promise.resolve(new Response(page, { status })));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('asking a relay by fetch', () => {
  it('is content when the relay refuses the name', async () => {
    const fetched = answered(525);

    expect(await askRelayByFetch('relay.kroma.direct', signal)).toBeNull();
    expect(fetched).toHaveBeenCalledWith('https://relay.kroma.direct/', {
      keepalive: false,
      signal,
    });
  });

  it('is content with a refusal that comes without a page', async () => {
    answered(525, null);

    expect(await askRelayByFetch('relay.kroma.direct', signal)).toBeNull();
  });

  it.each([521, 522, 523])('says that there is no way there on a %i', async (status) => {
    answered(status);

    expect(await askRelayByFetch('relay.kroma.direct', signal)).toBe('unreached');
  });

  it('says that a page from the relay is the wrong answer', async () => {
    answered(200);

    expect(await askRelayByFetch('relay.kroma.direct', signal)).toBe('wrong');
  });

  it('says that there is no way there when Cloudflare gives no answer in time', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('timed out')));

    expect(await askRelayByFetch('relay.kroma.direct', signal)).toBe('unreached');
  });
});
