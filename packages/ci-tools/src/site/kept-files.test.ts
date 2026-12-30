import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { keepFiles, type KeptEntry, type KeptKey, KeptKeys } from './kept-files';

const DAY = 24 * 60 * 60;
const NOW = 1_800_000_000;
const TWO_DAYS = { now: NOW * 1000, days: 2 };
const BUILD = ['assets/a.js', 'assets/b.js'];

const storeWith = (...kept: KeptKey[]) => ({
  list: vi.fn(async () => kept),
  put: vi.fn(async (_entries: readonly KeptEntry[]) => undefined),
  read: async (name: string) => ({
    name,
    type: 'text/javascript',
    bytes: new TextEncoder().encode('go()'),
  }),
});

describe('keeping the files of a build', () => {
  it('copies the ones the store does not have, for two days', async () => {
    const store = storeWith({ name: 'assets/a.js', expiration: NOW + 2 * DAY });

    const copied = await keepFiles(BUILD, store, TWO_DAYS);

    expect(copied).toEqual(['assets/b.js']);
    expect(store.put).toHaveBeenCalledExactlyOnceWith([
      {
        key: 'assets/b.js',
        value: expect.any(String),
        base64: true,
        expiration_ttl: 2 * DAY,
        metadata: { type: 'text/javascript', gzip: true },
      },
    ]);
  });

  it('compresses what it copies', async () => {
    const store = storeWith();

    await keepFiles(['assets/a.js'], store, TWO_DAYS);

    const [entry] = store.put.mock.calls.flat(2);
    expect(gunzipSync(Buffer.from(entry?.value ?? '', 'base64')).toString()).toBe('go()');
  });

  it('copies again the ones the store would forget within half of that', async () => {
    const store = storeWith(
      { name: 'assets/a.js', expiration: NOW + DAY },
      { name: 'assets/b.js', expiration: NOW + DAY + 1 },
    );

    expect(await keepFiles(BUILD, store, TWO_DAYS)).toEqual(['assets/a.js']);
  });

  it('waits for half of the days a site asks for before it copies again', async () => {
    const store = storeWith(
      { name: 'assets/a.js', expiration: NOW + 30 * DAY },
      { name: 'assets/b.js', expiration: NOW + 30 * DAY + 1 },
    );

    expect(await keepFiles(BUILD, store, { now: NOW * 1000, days: 60 })).toEqual(['assets/a.js']);
    expect(store.put).toHaveBeenCalledWith([
      expect.objectContaining({ key: 'assets/a.js', expiration_ttl: 60 * DAY }),
    ]);
  });

  it('writes nothing when the store has them all', async () => {
    const store = storeWith({ name: 'assets/a.js' }, { name: 'assets/b.js' });

    expect(await keepFiles(BUILD, store, TWO_DAYS)).toEqual([]);
    expect(store.put).not.toHaveBeenCalled();
  });

  it('refuses a site that is not built', async () => {
    const store = storeWith();

    await expect(keepFiles([], store, TWO_DAYS)).rejects.toThrow('build the site first');
    expect(store.list).not.toHaveBeenCalled();
  });

  it('reads the list wrangler prints, metadata and all', () => {
    const printed = [{ name: 'assets/a.js', expiration: NOW, metadata: { type: 'text/css' } }];

    expect(KeptKeys.parse(printed)).toEqual([{ name: 'assets/a.js', expiration: NOW }]);
  });
});
