import { afterEach, describe, expect, it, vi } from 'vitest';
import { sweep } from './index';
import { DAY, NOW, type Party, party, RELAY, type Service, service, VECTORS } from './test-support';

const TERABYTE = 1024 ** 4;
const MONTH_LATER = NOW + 31 * DAY;

afterEach(() => vi.useRealTimers());

async function licensed(plus: Service): Promise<{ id: string; server: Party }> {
  const server = await party();
  const { key, id } = await plus.grant('plus-10');
  await plus.ask(server, { act: 'activate', key, accounts: 1 });
  return { id, server };
}

async function used(plus: Service, server: Party): Promise<number> {
  const response = await plus.ask(server, { act: 'pass', accounts: 1 });
  return (await response.json()).licence.traffic.used;
}

describe('a traffic report', () => {
  it('adds up per licence and answers how fast each one goes', async () => {
    const plus = await service();
    const [one, two] = [await licensed(plus), await licensed(plus)];
    await plus.report('batch-01', { [one.id]: 100, [two.id]: 7 });

    const response = await plus.report('batch-02', { [one.id]: 50, lic_nobody: 9 });

    expect(await response.json()).toEqual({
      limits: [
        { lic: one.id, bps: 100_000_000, blocked: false },
        { lic: 'lic_nobody', bps: 0, blocked: true },
      ],
    });
    expect(await used(plus, one.server)).toBe(150);
    expect(await used(plus, two.server)).toBe(7);
  });

  it('counts once when the relay sends it again', async () => {
    const plus = await service();
    const { id, server } = await licensed(plus);

    const first = await plus.report('batch-01', { [id]: 100 });
    const again = await plus.report('batch-01', { [id]: 100 });

    expect(await again.json()).toEqual(await first.json());
    expect(await used(plus, server)).toBe(100);
  });

  it('slows a licence down as its month fills, and lets go the month after', async () => {
    const plus = await service();
    const { id } = await licensed(plus);

    const full = await plus.report('batch-01', { [id]: TERABYTE });
    vi.setSystemTime(MONTH_LATER * 1000);
    const after = await plus.report('batch-02', { [id]: 1 });

    expect((await full.json()).limits).toEqual([{ lic: id, bps: 4_000_000, blocked: false }]);
    expect((await after.json()).limits).toEqual([{ lic: id, bps: 100_000_000, blocked: false }]);
  });

  it('stops a licence the operator blocked', async () => {
    const plus = await service();
    const { id, server } = await licensed(plus);
    await plus.db
      .prepare("UPDATE licences SET hold = 'blocked', hold_reason = 'resold' WHERE id = ?1")
      .bind(id)
      .run();

    const { limits } = await (await plus.report('batch-01', { [id]: 1 })).json();
    const told = await (await plus.ask(server, { act: 'pass', accounts: 1 })).json();

    expect(limits).toEqual([{ lic: id, bps: 0, blocked: true }]);
    expect(told.relay).toBeNull();
    expect(told.licence.standing).toEqual({ state: 'blocked', reason: 'resold' });
  });

  it.each([
    ['the speed the operator chose', 2_000_000, 2_000_000],
    ['4 Mb/s when they chose none', null, 4_000_000],
  ])('slows a licence to %s', async (_, chosen, bps) => {
    const plus = await service();
    const { id } = await licensed(plus);
    await plus.db
      .prepare("UPDATE licences SET hold = 'slowed', hold_bps = ?2 WHERE id = ?1")
      .bind(id, chosen)
      .run();

    const { limits } = await (await plus.report('batch-01', { [id]: 1 })).json();

    expect(limits).toEqual([{ lic: id, bps, blocked: false }]);
  });

  it('counts on the day it was made, not the day it arrived', async () => {
    const plus = await service();
    const { id, server } = await licensed(plus);
    const nextMonth = Date.parse('2027-02-01T00:10:00Z') / 1000;
    vi.setSystemTime(nextMonth * 1000);

    await plus.report('batch-01', { [id]: 100 }, nextMonth - 20 * 60);

    expect(await used(plus, server)).toBe(0);
  });

  it('is read as the Rust side signs it', async () => {
    const plus = await service();
    plus.env.RELAYS = {
      de1: { address: 'de1.relay.test:443', key: VECTORS.relay.public, ips: ['192.0.2.8'] },
    };

    const response = await plus.post('/v1/relay/usage', {
      relay: 'de1',
      payload: VECTORS.usage.payload,
      signature: VECTORS.usage.signature,
    });

    expect(response.status).toBe(200);
  });
});

describe('a report nobody should believe', () => {
  it.each(['constructor', 'another'])('is one from the relay "%s"', async (relay) => {
    const plus = await service();
    const text = JSON.stringify({ batch: 'batch-01', ts: NOW, usage: [] });

    const response = await plus.post('/v1/relay/usage', {
      relay,
      payload: text,
      signature: await plus.relay.sign('usage', text),
    });

    expect(response.status).toBe(401);
  });

  it('is one a server signed', async () => {
    const plus = await service();
    const server = await party();
    const text = JSON.stringify({ batch: 'batch-01', ts: NOW, usage: [] });

    const response = await plus.post('/v1/relay/usage', {
      relay: RELAY,
      payload: text,
      signature: await server.sign('usage', text),
    });

    expect(response.status).toBe(401);
  });

  it.each([
    [-7 * DAY - 1, 400],
    [-7 * DAY, 200],
    [300, 200],
    [301, 400],
  ])('is one made %i seconds from now: %i', async (offset, status) => {
    const plus = await service();

    const response = await plus.report('batch-01', {}, NOW + offset);

    expect(response.status).toBe(status);
  });
});

describe('the nightly sweep', () => {
  it('forgets the months before last and keeps this one and the last', async () => {
    const plus = await service();
    const { id } = await licensed(plus);
    await plus.report('batch-01', { [id]: 1 });

    await sweep(plus.store, NOW + 62 * DAY);
    const kept = await plus.store.metered([id], '2000-01-01');
    await sweep(plus.store, NOW + 63 * DAY);
    const swept = await plus.store.metered([id], '2000-01-01');

    expect(kept[0]?.usedBytes).toBe(1);
    expect(swept[0]?.usedBytes).toBe(0);
  });

  it('remembers a report for as long as a relay may send it again', async () => {
    const plus = await service();
    const { id } = await licensed(plus);
    await plus.report('batch-01', { [id]: 100 });

    await sweep(plus.store, NOW + 7 * DAY);
    vi.setSystemTime((NOW + 7 * DAY) * 1000);
    await plus.report('batch-01', { [id]: 100 }, NOW);

    expect((await plus.store.metered([id], '2000-01-01'))[0]?.usedBytes).toBe(100);
  });

  it('forgets a licence a year after it ended, and never one that has no end', async () => {
    const plus = await service();
    const [ended, forLife] = [await plus.grant('plus-10', NOW), await plus.grant('unlimited')];

    await sweep(plus.store, NOW + 365 * DAY);
    const kept = await plus.store.metered([ended.id, forLife.id], '2000-01-01');
    await sweep(plus.store, NOW + 366 * DAY);
    const left = await plus.store.metered([ended.id, forLife.id], '2000-01-01');

    expect(kept).toHaveLength(2);
    expect(left.map(({ licence }) => licence.id)).toEqual([forLife.id]);
  });
});
