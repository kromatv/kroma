import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextMonth } from './calendar';
import { OVER_SECS } from './standing';
import {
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
} from './test-support';

const YEAR_END = NOW + 365 * DAY;
const PASS = /^v1\.[\w-]+\.[\w-]{86}$/;

afterEach(() => vi.useRealTimers());

async function payloadOf(response: Response) {
  const { relay } = await response.clone().json();
  return JSON.parse(atob(relay.pass.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
}

function activate(plus: Service, server: Party, key: string) {
  return plus.ask(server, { act: 'activate', key, accounts: 4 });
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
    const { key, id } = await plus.grant('plus-10', YEAR_END);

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
        plan: 'plus-10',
        standing: { state: 'active', bps: 100_000_000 },
        accounts: { count: 4, included: 10, slowedAt: null },
        traffic: { used: 0, included: 1024 ** 4, resetsAt: nextMonth(NOW) },
        paidUntil: YEAR_END,
        endsAt: YEAR_END,
        renews: false,
        isManaged: false,
      },
    });
  });

  it('is told when the key is not one', async () => {
    const plus = await service();
    const { key } = await plus.grant('plus-10');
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
    const left = await plus.ask(old, { act: 'pass', accounts: 4 });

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
    const [first, second] = [await plus.grant('plus-10'), await plus.grant('plus-50')];
    await activate(plus, server, first.key);

    const refused = await activate(plus, server, second.key);
    const released = await plus.ask(server, { act: 'release' });
    const taken = await activate(plus, server, second.key);

    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: 'already-licensed' });
    expect(released.status).toBe(200);
    expect((await taken.json()).licence.plan).toBe('plus-50');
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
    const without = await plus.ask(server, { act: 'pass', accounts: 1 });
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
    const { key } = await plus.grant('plus-10', NOW);

    const body = await (await activate(plus, server, key)).json();

    expect(body.relay).toBeNull();
    expect(body.licence.standing).toEqual({ state: 'ended' });
  });

  it('remembers how many accounts the server last had', async () => {
    const plus = await service();
    const server = await party();
    const { key, id } = await plus.grant('plus-10');
    const accounts = async () =>
      (await plus.store.metered([id], '2000-01-01'))[0]?.licence.accounts;

    await activate(plus, server, key);
    const first = await accounts();
    await plus.ask(server, { act: 'pass', accounts: 7 });

    expect(first).toBe(4);
    expect(await accounts()).toBe(7);
  });

  it('slows down a server that kept too many accounts for a month', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-10');

    await activate(plus, server, key);
    const first = await (await plus.ask(server, { act: 'pass', accounts: 11 })).json();
    vi.setSystemTime((NOW + OVER_SECS) * 1000);
    const slowed = await plus.ask(server, { act: 'pass', accounts: 12 });
    const back = await (await plus.ask(server, { act: 'pass', accounts: 10 })).json();

    expect(first.licence.accounts).toEqual({ count: 11, included: 10, slowedAt: NOW + OVER_SECS });
    expect((await payloadOf(slowed)).bps).toBe(4_000_000);
    expect(back.licence.standing.state).toBe('active');
    expect(back.licence.accounts.slowedAt).toBeNull();
  });

  it('forgets there were too many accounts once a bigger plan holds them all', async () => {
    const plus = await service();
    const server = await party();
    const { key, id } = await plus.grant('plus-10');
    await activate(plus, server, key);
    await plus.ask(server, { act: 'pass', accounts: 11 });

    await plus.db.prepare("UPDATE licences SET plan = 'plus-25' WHERE id = ?1").bind(id).run();
    await plus.ask(server, { act: 'pass', accounts: 11 });

    const [held] = await plus.store.metered([id], '2000-01-01');
    expect(held?.licence).toMatchObject({ accounts: 11, overSince: null });
  });
});

describe('a server that tries to get more than its licence', () => {
  it('starts no new month of too many accounts by giving the licence back and taking it again', async () => {
    const plus = await service();
    const server = await party();
    const { key } = await plus.grant('plus-10');
    await activate(plus, server, key);
    await plus.ask(server, { act: 'pass', accounts: 11 });

    vi.setSystemTime((NOW + OVER_SECS - DAY) * 1000);
    const { key: fresh } = await (await plus.ask(server, { act: 'release' })).json();
    const taken = await plus.ask(server, { act: 'activate', key: fresh, accounts: 11 });

    expect((await taken.json()).licence.accounts.slowedAt).toBe(NOW + OVER_SECS);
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
    const { key } = await plus.grant('plus-10');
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
    const text = JSON.stringify({ act: 'pass', to: HOST, ts: NOW, accounts: 1 });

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

    const response = await plus.ask(await party(), { act: 'pass', to: 'evil.test', accounts: 1 });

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

    const response = await plus.ask(await party(), { act: 'pass', accounts: 1, ts: NOW + offset });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(
      status === 200 ? { relay: null, licence: null } : { error: 'clock', now: NOW },
    );
  });

  it('is one of too many', async () => {
    const plus = await service();
    plus.env.CALLER_LIMIT = deny();

    const response = await plus.ask(await party(), { act: 'pass', accounts: 1 });

    expect(response.status).toBe(429);
  });
});
