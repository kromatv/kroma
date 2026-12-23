import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextMonth } from './calendar';
import {
  addRelay,
  DAY,
  deny,
  HOST,
  NOW,
  type Party,
  party,
  RELAY,
  RELAY_ADDRESS,
  type Service,
  service,
  VECTORS,
} from './test-support';

const YEAR_END = NOW + 365 * DAY;
const PASS = /^v1\.[\w-]+\.[\w-]{86}$/;

afterEach(() => vi.useRealTimers());

async function payloadOf(response: Response) {
  const { relay } = await response.clone().json();
  return JSON.parse(atob(relay.pass.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
}

function activate(plus: Service, server: Party, key: string) {
  return plus.ask(server, { act: 'activate', key });
}

/** What each of these servers is answered, one after the other. */
function inTurn(plus: Service, servers: readonly Party[], key: string): Promise<number[]> {
  return servers.reduce<Promise<number[]>>(async (before, server) => {
    const statuses = await before;
    const { status } = await activate(plus, server, key);
    return [...statuses, status];
  }, Promise.resolve([]));
}

describe('a server with a key', () => {
  it('gets the licence and a pass for a day', async () => {
    const plus = await service();
    const server = await party();
    const { key, id } = await plus.grant('plus-home', YEAR_END);

    const response = await activate(plus, server, key.toLowerCase());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
    expect(await payloadOf(response)).toEqual({
      lic: id,
      srv: server.publicKey,
      iat: NOW,
      exp: NOW + DAY,
      bps: 100_000_000,
    });
    expect(await response.json()).toEqual({
      relay: {
        pass: expect.stringMatching(PASS),
        zone: 'relay.test',
        names: 'https://plus.kroma.tv/v1/name',
        relays: [{ name: RELAY, address: RELAY_ADDRESS, key: plus.relay.publicKey }],
      },
      licence: {
        plan: 'plus-home',
        name: null,
        domain: null,
        standing: { state: 'active', bps: 100_000_000 },
        traffic: { used: 0, included: 1024 ** 4, resetsAt: nextMonth(NOW) },
        paidUntil: YEAR_END,
        endsAt: YEAR_END,
        renews: false,
        isManaged: false,
        place: { chosen: null, at: 'de', open: [{ id: 'de', country: 'DE', city: null }] },
      },
    });
  });

  it('is told which relays seal what they say, and nothing of those that do not', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-home');
    await addRelay(plus.db, { name: 'de1', key: VECTORS.relay.public, ip: '192.0.2.8' });
    await plus.db.prepare("UPDATE relays SET sealed = 1 WHERE name = 'de1'").run();

    const { relay } = await (await activate(plus, server, key)).json();

    expect(relay.relays).toEqual([
      {
        name: 'de1',
        address: 'de1.relay.test:443',
        key: VECTORS.relay.public,
        sealed: true,
      },
      { name: RELAY, address: RELAY_ADDRESS, key: plus.relay.publicKey },
    ]);
  });

  it('is told when the key is not one', async () => {
    const plus = await service();
    const { key } = await plus.grant('plus-home');
    const wrong = key.endsWith('0') ? key.replace(/.$/, '1') : key.replace(/.$/, '0');

    const response = await activate(plus, await party(), wrong);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'unknown-key' });
  });

  it('takes the licence from the server that had it', async () => {
    const plus = await service();
    const [old, fresh] = [await party(), await party()];
    const { key } = await plus.grant('unlimited');
    await activate(plus, old, key);

    const moved = await activate(plus, fresh, key);
    const left = await plus.ask(old, { act: 'pass' });

    expect((await moved.json()).relay.pass).toMatch(PASS);
    expect(await left.json()).toEqual({ relay: null, licence: null });
  });

  it('cannot pass one licence round many servers', async () => {
    const plus = await service();
    const { key } = await plus.grant('unlimited');
    const servers = await Promise.all(Array.from({ length: 6 }, party));

    const statuses = await inTurn(plus, servers, key);
    vi.setSystemTime((NOW + 31 * DAY) * 1000);
    const later = await inTurn(plus, servers.slice(-1), key);

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(later).toEqual([200]);
  });

  it('activates the licence it already holds as often as it likes', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('unlimited');

    const statuses = await inTurn(
      plus,
      Array.from({ length: 7 }, () => server),
      key,
    );

    expect(new Set(statuses)).toEqual(new Set([200]));
  });

  it('keeps the licence it has until it gives it back', async () => {
    const plus = await service();
    const server = await party();
    const [first, second] = [await plus.grant('plus-home'), await plus.grant('plus-circle')];
    await activate(plus, server, first.key);

    const refused = await activate(plus, server, second.key);
    const released = await plus.ask(server, { act: 'release' });
    const taken = await activate(plus, server, second.key);

    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: 'already-licensed' });
    expect(released.status).toBe(200);
    expect((await taken.json()).licence.plan).toBe('plus-circle');
  });
});

describe('a new key', () => {
  it('replaces the old one and moves the licence', async () => {
    const plus = await service();
    const [server, next] = [await party(), await party()];
    const { key } = await plus.grant('unlimited');
    await activate(plus, server, key);

    const { key: fresh } = await (await plus.ask(server, { act: 'key' })).json();
    const stale = await activate(plus, next, key);
    const moved = await activate(plus, next, fresh);

    expect(stale.status).toBe(404);
    expect(moved.status).toBe(200);
  });

  it('is given once for one request, however often it is sent', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('unlimited');
    await activate(plus, server, key);

    const first = await plus.ask(server, { act: 'key', ts: NOW });
    const again = await plus.ask(server, { act: 'key', ts: NOW });
    const later = await plus.ask(server, { act: 'release', ts: NOW + 1 });

    expect([first.status, again.status, later.status]).toEqual([200, 409, 200]);
    expect(await again.json()).toEqual({ error: 'no-licence-or-already-asked' });
  });

  it('comes with the licence given back, which no server holds then', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('unlimited');
    await activate(plus, server, key);

    const { key: fresh } = await (await plus.ask(server, { act: 'release' })).json();
    const without = await plus.ask(server, { act: 'pass' });
    const back = await activate(plus, server, fresh);

    expect(await without.json()).toEqual({ relay: null, licence: null });
    expect(back.status).toBe(200);
  });

  it('is nothing a server without a licence can ask for', async () => {
    const plus = await service();

    const response = await plus.ask(await party(), { act: 'key' });

    expect(response.status).toBe(409);
  });
});

describe('a pass', () => {
  it('is refused to a licence that ended, with the licence to renew', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-home', NOW);

    const body = await (await activate(plus, server, key)).json();

    expect(body.relay).toBeNull();
    expect(body.licence.standing).toEqual({ state: 'ended' });
  });
});

describe('a server that tries to get more than its licence', () => {
  it('is believed on nothing it says about itself', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-home');
    const honest = await (await activate(plus, server, key)).json();

    const liar = await plus.ask(server, { act: 'pass', accounts: 1, plan: 'unlimited', bps: 1e12 });

    expect(await liar.clone().json()).toEqual(honest);
    expect((await payloadOf(liar)).bps).toBe(100_000_000);
  });

  it('stays slowed when it gives the licence back and takes it again', async () => {
    const plus = await service();
    const [server, next] = [await party(), await party()];
    const { key, id } = await plus.grant('plus-home');
    await activate(plus, server, key);
    await plus.report('batch-01', { [id]: 1024 ** 4 });

    const { key: fresh } = await (await plus.ask(server, { act: 'release' })).json();
    const taken = await activate(plus, next, fresh);

    expect((await payloadOf(taken)).bps).toBe(4_000_000);
  });

  it('moves no more often by asking from many servers at the same instant', async () => {
    const plus = await service();
    const { key } = await plus.grant('unlimited');
    const servers = await Promise.all(Array.from({ length: 20 }, party));

    const answers = await Promise.all(servers.map((server) => activate(plus, server, key)));

    const statuses = answers.map(({ status }) => status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(15);
  });

  it('gets no second key from a request that was already answered', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-home');
    await activate(plus, server, key);

    const { key: fresh } = await (await plus.ask(server, { act: 'release', ts: NOW })).json();
    await activate(plus, server, fresh);
    const replayed = await plus.ask(server, { act: 'release', ts: NOW });

    expect(replayed.status).toBe(409);
  });
});

describe('a request nobody should believe', () => {
  it('is one another key signed', async () => {
    const plus = await service();
    const [server, thief] = [await party(), await party()];
    const text = JSON.stringify({ act: 'pass', to: HOST, ts: NOW });

    const response = await plus.post('/v1/server', {
      server: server.publicKey,
      payload: text,
      signature: await thief.sign('plus', text),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'not-signed' });
  });

  it('is one signed for another service', async () => {
    const plus = await service();

    const response = await plus.ask(await party(), { act: 'pass', to: 'evil.test' });

    expect(response.status).toBe(401);
  });

  it('is one that asks for something else', async () => {
    const plus = await service();

    const response = await plus.ask(await party(), { act: 'grant' });

    expect(response.status).toBe(401);
  });

  it('is one that is no request at all', async () => {
    const plus = await service();
    const server = await party();
    const signature = await server.sign('plus', 'hello');

    const response = await plus.post('/v1/server', {
      server: server.publicKey,
      payload: 'hello',
      signature,
    });

    expect(response.status).toBe(401);
  });

  it.each([
    [-301, 400],
    [-300, 200],
    [300, 200],
    [301, 400],
  ])('is one from a clock %i seconds off: %i', async (offset, status) => {
    const plus = await service();

    const response = await plus.ask(await party(), { act: 'pass', ts: NOW + offset });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(
      status === 200 ? { relay: null, licence: null } : { error: 'clock', now: NOW },
    );
  });

  it('is one of too many', async () => {
    const plus = await service();
    plus.env.CALLER_LIMIT = deny();

    const response = await plus.ask(await party(), { act: 'pass' });

    expect(response.status).toBe(429);
  });
});
