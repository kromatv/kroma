import { afterEach, describe, expect, it, vi } from 'vitest';
import { communityForRequest, communityPayload } from './get-community';

vi.mock('@tanstack/react-start/server', () => ({
  getRequest: () => new Request('https://modules.kroma.tv/module/tv.kroma.vpn?tab=history'),
}));

function offline() {
  vi.stubGlobal('caches', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('offline');
    }),
  );
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('communityPayload', () => {
  it('names the community registry under the origin, with the registries the list names', async () => {
    offline();

    expect(await communityPayload('https://modules.example.org')).toEqual({
      registry: 'https://modules.example.org/community',
      registries: [],
    });
  });
});

describe('communityForRequest', () => {
  it('names the community registry on the origin the page was reached at', async () => {
    offline();

    const payload = await communityForRequest();

    expect(payload.registry).toBe('https://modules.kroma.tv/community');
  });
});
