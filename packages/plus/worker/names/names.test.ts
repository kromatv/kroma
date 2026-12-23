import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { GRACE_SECS } from '../standing';
import { relayStore } from '../fleet/relay-store';
import {
  addRelay,
  DAY,
  deny,
  NOW,
  party,
  RELAY,
  RELAY_IP,
  service,
  VECTORS,
} from '../test-support';
import { hostOf } from './host';
import { MAX_ASKS } from './name-store';
import {
  ACCOUNT,
  askName,
  type Cloudflare,
  holder,
  recordsFor,
  ZONE,
  ZONE_ID,
} from './test-support';

const OTHER_ACCOUNT = 'https://acme-v02.api.letsencrypt.org/acme/acct/7';

const pass = { act: 'pass' };
const SECOND = { name: 'nbg-1', key: VECTORS.relay.public, ip: '192.0.2.8' };

const addressesOf = (zone: Cloudflare, host: string) =>
  zone
    .of(host)
    .filter(({ type }) => type === 'A')
    .map(({ content }) => content);

afterEach(() => vi.useRealTimers());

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

  it('leads to a relay that opened once its server was told of it', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    vi.setSystemTime((NOW + 60) * 1000);
    await addRelay(plus.db, { ...SECOND, openedAt: NOW + 30 });

    await askName(plus, server);
    const before = addressesOf(zone, host);
    await plus.ask(server, pass);

    expect(before).toEqual([RELAY_IP]);
    expect(addressesOf(zone, host)).toEqual([RELAY_IP, SECOND.ip]);
  });

  it('leaves a relay that is no longer heard, and comes back to it', async () => {
    const { plus, zone, server, host } = await holder();
    await addRelay(plus.db, SECOND);
    await askName(plus, server);
    const before = addressesOf(zone, host);
    vi.setSystemTime((NOW + 3600) * 1000);

    await plus.report('batch-01', {});
    await plus.ask(server, pass);
    const without = addressesOf(zone, host);
    await relayStore(plus.db).heard(SECOND.name, 0, NOW + 3600);
    await plus.ask(server, pass);

    expect(before).toEqual([RELAY_IP, SECOND.ip]);
    expect(without).toEqual([RELAY_IP]);
    expect(addressesOf(zone, host)).toEqual([RELAY_IP, SECOND.ip]);
  });

  it('leaves a relay at the time it stops being used, and its server is told of the others', async () => {
    const { plus, zone, server, host } = await holder();
    await addRelay(plus.db, SECOND);
    const leaving = 'UPDATE relays SET leaving_at = ?1 WHERE name = ?2';
    await plus.db
      .prepare(leaving)
      .bind(NOW + 60, SECOND.name)
      .run();
    await askName(plus, server);
    const before = addressesOf(zone, host);
    const told = (await (await plus.ask(server, pass)).json()).relay.relays;
    vi.setSystemTime((NOW + 60) * 1000);

    const { relay } = await (await plus.ask(server, pass)).json();

    expect(before).toEqual([RELAY_IP, SECOND.ip]);
    expect(told.map(({ name }: { name: string }) => name)).toEqual([RELAY, SECOND.name]);
    expect(relay.relays.map(({ name }: { name: string }) => name)).toEqual([RELAY]);
    expect(addressesOf(zone, host)).toEqual([RELAY_IP]);
  });

  it('stays where it leads when no relay is heard', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    vi.setSystemTime((NOW + 3600) * 1000);

    await plus.ask(server, pass);

    expect(addressesOf(zone, host)).toEqual([RELAY_IP]);
  });

  it('stays where it leads while its server knows none of the relays that are there', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    vi.setSystemTime((NOW + 3600) * 1000);
    await addRelay(plus.db, { ...SECOND, openedAt: NOW + 3000 });
    await relayStore(plus.db).heard(SECOND.name, 0, NOW + 3600);

    await askName(plus, server);

    expect(addressesOf(zone, host)).toEqual([RELAY_IP]);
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
  it('forgets a server that gave its licence back, and has it again with the licence', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);

    const { key } = await (await plus.ask(server, { act: 'release' })).json();
    const released = zone.of(host);
    await plus.ask(server, { act: 'activate', key });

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

    await plus.ask(await party(), { act: 'activate', key });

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
    await plus.db.prepare("UPDATE relays SET ip = '192.0.2.9'").run();

    await plus.ask(server, pass);

    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT, '192.0.2.9'));
  });

  it('is left alone while there is no relay to lead to', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    await plus.db.prepare('UPDATE relays SET leaving_at = ?1').bind(NOW).run();

    await plus.ask(server, pass);
    const same = await askName(plus, server);
    const another = await askName(plus, server, { account: OTHER_ACCOUNT });

    expect([same.status, another.status]).toEqual([200, 503]);
    expect(await another.json()).toEqual({ error: 'no-names' });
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
