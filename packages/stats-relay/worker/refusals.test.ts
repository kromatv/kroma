import { afterEach, describe, expect, it, vi } from 'vitest';
import { get, post, send, undeclared } from './relay.fixture';
import { deny, memoryStore, ping, row } from './test-support';

const CEILING = 4096;

afterEach(() => {
  vi.restoreAllMocks();
});

function counted() {
  const keys: string[] = [];
  const limit = ({ key }: { key: string }) => {
    keys.push(key);
    return Promise.resolve({ success: true });
  };
  return { keys, limit };
}

const from = (address: string) => post('/v1/ping', ping(), { 'cf-connecting-ip': address });

const padded = (length: number) => ' '.repeat(length);

describe('what the collector refuses, and how it says so', () => {
  it.each(['/v1/ping', '/v1/forget'])('a body over the ceiling on %s', async (path) => {
    const declared = post(path, {}, { 'content-length': String(CEILING + 1) });
    const silent = undeclared(path, padded(CEILING + 1));

    const answers = [await send(memoryStore(), declared), await send(memoryStore(), silent)];

    expect(answers.map((res) => res.status)).toEqual([413, 413]);
    expect(await answers[0]?.json()).toEqual({ error: 'body too large' });
    expect(await answers[1]?.json()).toEqual({ error: 'body too large' });
  });

  it.each(['/v1/ping', '/v1/forget'])(
    'a body that says nothing on %s, at the ceiling or empty',
    async (path) => {
      const atCeiling = await send(memoryStore(), undeclared(path, padded(CEILING)));
      const empty = await send(memoryStore(), undeclared(path));

      expect([atCeiling.status, empty.status]).toEqual([400, 400]);
      expect(await atCeiling.json()).toEqual({ error: 'body is not JSON' });
      expect(await empty.json()).toEqual({ error: 'body is not JSON' });
    },
  );

  it('an install that pings or erases itself far too often', async () => {
    const busy = { PING_LIMIT: deny() };

    const pinged = await send(memoryStore(), post('/v1/ping', ping()), busy);
    const forgotten = await send(memoryStore(), post('/v1/forget', { id: ping().id }), busy);

    expect([pinged.status, forgotten.status]).toEqual([429, 429]);
    expect(await pinged.json()).toEqual({ error: 'too many pings for this install' });
    expect(await forgotten.json()).toEqual({ error: 'too many requests for this install' });
  });

  it('a source minting install after install', async () => {
    const res = await send(memoryStore(), post('/v1/ping', ping()), { NEW_ID_LIMIT: deny() });

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'too many new installs from here' });
  });

  it('a route and a method it does not have', async () => {
    const unknown = await send(memoryStore(), get('/nope'));
    const read = await send(memoryStore(), get('/v1/ping'));

    expect([unknown.status, read.status]).toEqual([404, 404]);
    expect(await unknown.json()).toEqual({ error: 'not found' });
  });

  it('nothing it can explain, when something breaks behind a route', async () => {
    const logged = vi.spyOn(console, 'error').mockReturnValue(undefined);
    const broken = { ...memoryStore(), all: () => Promise.reject(new Error('no such table')) };

    const res = await send(broken, get('/v1/stats'));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal error' });
    expect(logged.mock.calls).toEqual([
      ['{"event":"stats.unhandled","message":"Error: no such table"}'],
    ]);
  });
});

describe('the limits a report draws on', () => {
  it('are one for the install and one for the address a new one came from, neither named', async () => {
    const perInstall = counted();
    const perSource = counted();
    const limits = { PING_LIMIT: perInstall, NEW_ID_LIMIT: perSource };

    await send(memoryStore(), from('203.0.113.7'), limits);
    await send(memoryStore(), from('203.0.113.8'), limits);

    expect(perInstall.keys).toHaveLength(2);
    expect(new Set(perInstall.keys).size).toBe(1);
    expect(new Set(perSource.keys).size).toBe(2);
    expect([...perInstall.keys, ...perSource.keys].join(' ')).toMatch(/^([0-9a-f]{64} ?){4}$/);
  });

  it('leave a known install out of the one for new ones', async () => {
    const perSource = counted();

    await send(memoryStore([row()]), post('/v1/ping', ping()), { NEW_ID_LIMIT: perSource });

    expect(perSource.keys).toEqual([]);
  });

  it('count together the new installs whose address nobody knows', async () => {
    const perSource = counted();

    await send(memoryStore(), post('/v1/ping', ping()), { NEW_ID_LIMIT: perSource });
    await send(memoryStore(), post('/v1/ping', ping({ id: 'b'.repeat(64) })), {
      NEW_ID_LIMIT: perSource,
    });

    expect(new Set(perSource.keys).size).toBe(1);
  });
});

describe('the country of a report', () => {
  it.each([
    [{ 'cf-ipcountry': 'ch' }, 'CH'],
    [{ 'cf-ipcountry': ' fr ' }, 'FR'],
    [{ 'cf-ipcountry': 'CHE' }, null],
    [{}, null],
  ])('is read off %j as %j', async (headers, expected) => {
    const store = memoryStore();

    await send(store, post('/v1/ping', ping(), headers));

    expect(store.rows.get(ping().id)?.country).toBe(expected);
  });

  it('is the one on the request before the one in its header', async () => {
    const store = memoryStore();
    const request = post('/v1/ping', ping(), { 'cf-ipcountry': 'CH' });

    await send(store, Object.assign(request, { cf: { country: 'fr' } }));

    expect(store.rows.get(ping().id)?.country).toBe('FR');
  });
});
