import { afterEach, describe, expect, it, vi } from 'vitest';
import { dropDevEntry, registerDevEntry } from './dev-entry';

const server = { url: 'http://localhost:4040', token: 'tok' };
const ENTRY = 'http://127.0.0.1:5199/src/module.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

function answering(status: number) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('registerDevEntry', () => {
  it("puts the entry under the module's dev-entry route as the signed-in account", async () => {
    const fetch = answering(204);

    const took = await registerDevEntry(server, 'tv.acme.notes', ENTRY);

    expect(took).toBe(true);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('http://localhost:4040/api/admin/modules/tv.acme.notes/dev-entry');
    expect(init?.method).toBe('PUT');
    expect(init?.headers).toMatchObject({ authorization: 'Bearer tok' });
    expect(init?.body).toBe(JSON.stringify({ entry: ENTRY }));
  });

  it('reports a server that predates the route as not taking it', async () => {
    answering(404);

    await expect(registerDevEntry(server, 'tv.acme.notes', ENTRY)).resolves.toBe(false);
  });

  it('reports a server that does not answer as not taking it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('refused'))),
    );

    await expect(registerDevEntry(server, 'tv.acme.notes', ENTRY)).resolves.toBe(false);
  });
});

describe('dropDevEntry', () => {
  it('deletes the registration', async () => {
    const fetch = answering(204);

    await dropDevEntry(server, 'tv.acme.notes');

    expect(fetch.mock.calls[0]?.[1]?.method).toBe('DELETE');
  });

  it('settles when the server is gone', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('refused'))),
    );

    await expect(dropDevEntry(server, 'tv.acme.notes')).resolves.toBeUndefined();
  });
});
