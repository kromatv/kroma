import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { GRACE_SECS } from '../standing';
import {
  DAY,
  deny,
  NOW,
  type Party,
  party,
  RELAY_IP,
  type Service,
  service,
  VECTORS,
} from '../test-support';
import { hostOf } from './host';
import { MAX_ASKS } from './name-store';
import { ACCOUNT, askName, cloudflare, ZONE_ID } from './test-support';

const OTHER_ACCOUNT = 'https://acme-v02.api.letsencrypt.org/acme/acct/7';
const ZONE = 'relay.test';

afterEach(() => vi.useRealTimers());

interface Holder {
  plus: Service;
  zone: ReturnType<typeof cloudflare>;
  server: Party;
  host: string;
  key: string;
  id: string;
}

/** A server with a licence, and the zone its name goes in. */
async function holder(paidUntil?: number): Promise<Holder> {
  const plus = await service();
  const zone = cloudflare(plus);
  const server = await party();
  const { key, id } = await plus.grant('plus-10', paidUntil);
  await plus.ask(server, { act: 'activate', key, accounts: 1 });
  return { plus, zone, server, host: await hostOf(server.publicKey, ZONE), key, id };
}

function recordsFor(host: string, account: string, ip = RELAY_IP) {
  const value = `letsencrypt.org; accounturi=${account}; validationmethods=tls-alpn-01`;
  return [
    { type: 'A', name: host, content: ip, ttl: 300, proxied: false },
    { type: 'CAA', name: host, data: { flags: 0, tag: 'issue', value }, ttl: 300 },
  ];
}

describe('the name of a server', () => {
  it('is the host and the request the Rust side makes', async () => {
    const { server, name } = VECTORS;
    const plus = await service();

    const response = await plus.post('/v1/name', {
      server: server.public,
      payload: name.payload,
      signature: name.signature,
    });

    expect(await hostOf(server.public, ZONE)).toBe(name.host);
    expect(await response.json()).toEqual({ error: 'no-names' });
  });

  it('leads to the relays, and to one account that may have it certified', async () => {
    const { plus, zone, server, host } = await holder();

    const response = await askName(plus, server);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ host, wait: 30 });
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
    expect(zone.calls).toEqual([
      `GET /client/v4/zones/${ZONE_ID}/dns_records`,
      `POST /client/v4/zones/${ZONE_ID}/dns_records/batch`,
    ]);
  });

  it('leads to every address of every relay', async () => {
    const { plus, zone, server, host } = await holder();
    const relay = { address: 'nbg-1.relay.test:443', key: VECTORS.relay.public };
    plus.env.RELAYS = {
      a: { ...relay, ips: ['192.0.2.1', '2001:db8::1'] },
      b: { ...relay, ips: ['192.0.2.2'] },
    };

    await askName(plus, server);

    expect(zone.of(host).map(({ type, content }) => [type, content])).toEqual([
      ['A', '192.0.2.1'],
      ['AAAA', '2001:db8::1'],
      ['A', '192.0.2.2'],
      ['CAA', undefined],
    ]);
  });

  it('is written once however often the same account is told', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    const written = zone.calls.length;

    const response = await askName(plus, server);

    expect(await response.json()).toEqual({ host, wait: 0 });
    expect(zone.calls).toHaveLength(written);
  });

  it('is no longer certified for the account it had before', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);

    await askName(plus, server, { account: OTHER_ACCOUNT });

    expect(zone.of(host)).toEqual(recordsFor(host, OTHER_ACCOUNT));
  });

  it('is refused without a licence, with one that was blocked and with one that ended', async () => {
    const { plus, zone, server, id } = await holder(NOW + DAY);
    const stranger = await askName(plus, await party());
    await plus.db.prepare("UPDATE licences SET hold = 'blocked' WHERE id = ?1").bind(id).run();
    const blocked = await askName(plus, server);
    await plus.db.prepare('UPDATE licences SET hold = NULL WHERE id = ?1').bind(id).run();
    vi.setSystemTime((NOW + DAY) * 1000);
    const ended = await askName(plus, server);

    expect([stranger.status, blocked.status, ended.status]).toEqual([403, 403, 403]);
    expect(await stranger.json()).toEqual({ error: 'no-licence' });
    expect(zone.calls).toEqual([]);
  });

  it('is refused for anything but an account of the one authority', async () => {
    const { plus, zone, server } = await holder();
    const accounts = [
      'https://acme.example/acct/1',
      `${ACCOUNT}; validationmethods=dns-01`,
      `${ACCOUNT}/`,
      'http://acme-v02.api.letsencrypt.org/acme/acct/1',
    ];

    const responses = await Promise.all(
      accounts.map((account) => askName(plus, server, { account })),
    );

    expect(responses.map(({ status }) => status)).toEqual([401, 401, 401, 401]);
    expect(zone.calls).toEqual([]);
  });

  it('is refused when it was not signed for this, for us or just now, or by a flood', async () => {
    const { plus, server } = await holder();
    const payload = JSON.stringify({ to: 'plus.kroma.tv', ts: NOW, account: ACCOUNT });
    const signature = await server.sign('plus', payload);
    const elsewhere = await askName(plus, server, { to: 'plus.example' });
    const late = await askName(plus, server, { ts: NOW - 301 });
    const borrowed = await plus.post('/v1/name', { server: server.publicKey, payload, signature });
    plus.env.CALLER_LIMIT = deny();
    const flood = await askName(plus, server);

    expect([elsewhere.status, late.status, borrowed.status, flood.status]).toEqual([
      401, 400, 401, 429,
    ]);
  });

  it('may be asked for so many times a day', async () => {
    const { plus, zone, server, host } = await holder();
    const all = await Promise.all(Array.from({ length: MAX_ASKS }, () => askName(plus, server)));

    const oneMore = await askName(plus, server, { account: OTHER_ACCOUNT });
    vi.setSystemTime((NOW + DAY) * 1000);
    const nextDay = await askName(plus, server);

    expect(new Set(all.map(({ status }) => status))).toEqual(new Set([200]));
    expect(oneMore.status).toBe(429);
    expect(await oneMore.json()).toEqual({ error: 'asked-too-often' });
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
    expect(nextDay.status).toBe(200);
  });
});

describe('the zone', () => {
  const pass = { act: 'pass', accounts: 1 };

  it('forgets a server that gave its licence back, and has it again with the licence', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);

    const { key } = await (await plus.ask(server, { act: 'release' })).json();
    const released = zone.of(host);
    await plus.ask(server, { act: 'activate', key, accounts: 1 });

    expect(released).toEqual([]);
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
  });

  it.each([
    { left: 1, writes: 1 },
    { left: 0, writes: 0 },
  ])('takes out the $left records a person left there', async ({ left, writes }) => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    zone.keep(host, left);
    zone.calls.length = 0;

    await plus.ask(server, { act: 'release' });

    expect(zone.of(host)).toEqual([]);
    expect(zone.calls.filter((call) => call.startsWith('POST'))).toHaveLength(writes);
  });

  it('forgets the server a licence left', async () => {
    const { plus, zone, server, host, key } = await holder();
    await askName(plus, server);

    await plus.ask(await party(), { act: 'activate', key, accounts: 1 });

    expect(zone.of(host)).toEqual([]);
  });

  it.each([
    { kind: 'was given for a time', renews: 0, end: NOW + DAY },
    { kind: 'renews and is late', renews: 1, end: NOW + DAY + GRACE_SECS },
  ])('forgets at night a licence that $kind, on the day it stops', async ({ renews, end }) => {
    const { plus, zone, server, host, id } = await holder(NOW + DAY);
    await plus.db.prepare('UPDATE licences SET renews = ?2 WHERE id = ?1').bind(id, renews).run();
    await askName(plus, server);

    vi.setSystemTime((end - 1) * 1000);
    await worker.scheduled({}, plus.env);
    const before = zone.of(host);
    vi.setSystemTime(end * 1000);
    await worker.scheduled({}, plus.env);

    expect(before).toEqual(recordsFor(host, ACCOUNT));
    expect(zone.of(host)).toEqual([]);
  });

  it('follows the relays when one moves', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    const moved = {
      address: 'fsn-1.relay.test:443',
      key: VECTORS.relay.public,
      ips: ['192.0.2.9'],
    };
    plus.env.RELAYS = { 'fsn-1': moved };

    await plus.ask(server, pass);

    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT, '192.0.2.9'));
  });

  it('is left alone while there is no relay to lead to', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    plus.env.RELAYS = {};

    await plus.ask(server, pass);
    const asked = await askName(plus, server);

    expect(asked.status).toBe(503);
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
  });

  it('does not keep a pass from a server while it cannot be written, and is put right after', async () => {
    const { plus, zone, server, host } = await holder();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    zone.status = 500;
    const asked = await askName(plus, server);
    const passed = await plus.ask(server, pass);
    const before = zone.of(host);

    zone.status = 200;
    await plus.ask(server, pass);

    expect([asked.status, passed.status]).toEqual([500, 200]);
    expect(before).toEqual([]);
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
    expect(logged.mock.calls.join()).toContain('cloudflare answered 500');
    expect(logged.mock.calls.join()).not.toContain(host);
  });

  it('remembers who asked for as long as a certificate may last', async () => {
    const { plus, server } = await holder();
    await askName(plus, server);
    await plus.ask(server, { act: 'release' });
    const known = async () =>
      (await plus.db.prepare('SELECT server FROM names').bind().all()).results.length;

    vi.setSystemTime((NOW + 90 * DAY) * 1000);
    await worker.scheduled({}, plus.env);
    const lastDay = await known();
    vi.setSystemTime((NOW + 90 * DAY + 1) * 1000);
    await worker.scheduled({}, plus.env);

    expect([lastDay, await known()]).toEqual([1, 0]);
  });
});
