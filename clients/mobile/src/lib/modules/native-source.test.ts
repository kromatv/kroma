import { describe, expect, it, vi } from 'vitest';
import { fetchText, nativeSourceOf } from './native-source';

function answering(body: string, status: number) {
  const fetched = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(new Response(body, { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('fetchText', () => {
  it('reads the script at the address, sending no session', async () => {
    const fetched = answering('exports.default = 1;', 200);

    await expect(fetchText('https://media.example/modules/a/native.js')).resolves.toBe(
      'exports.default = 1;',
    );
    expect(fetched).toHaveBeenCalledWith('https://media.example/modules/a/native.js');
  });

  it('names the status of an address that answered with an error', async () => {
    answering('gone', 404);

    await expect(fetchText('https://media.example/x.js')).rejects.toThrow(
      'https://media.example/x.js answered 404',
    );
  });
});

describe('nativeSourceOf', () => {
  it("reads the module list and the bundles off the client's server", async () => {
    const list = vi.fn(() => Promise.resolve([]));

    const source = nativeSourceOf({ baseUrl: 'https://media.example', modules: { list } });

    await expect(source.listModules()).resolves.toEqual([]);
    expect(source.baseUrl).toBe('https://media.example');
    expect(source.fetchSource).toBe(fetchText);
  });
});
