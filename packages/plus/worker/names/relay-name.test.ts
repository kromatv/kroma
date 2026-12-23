import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../plus-worker';
import { NOW, RELAY_IP, type Service, service } from '../test-support';
import { cloudflare, ZONE } from './test-support';

const HOST = `relay.${ZONE}`;

afterEach(() => {
  vi.useRealTimers();
});

async function watched() {
  const plus = await service();
  const zone = cloudflare(plus);
  vi.setSystemTime(NOW * 1000);
  const run = () => worker.scheduled({ cron: '*/5 * * * *' }, plus.env);
  return { plus, zone, run };
}

const opens = ({ db }: Service, relay: { name: string; ip: string; opened: number | null }) =>
  db
    .prepare(
      "INSERT INTO relays (name, address, ip, key, room_tb, opened_at) VALUES (?1, ?2 || ':443', ?2, 'a-key', 17, ?3)",
    )
    .bind(relay.name, relay.ip, relay.opened)
    .run();

const address = (ip: string, type = 'A') => ({
  type,
  name: HOST,
  content: ip,
  ttl: 300,
  proxied: false,
});

describe('the name that leads to the relays', () => {
  it('has the address of every relay in use, and nobody may certify it', async () => {
    const { plus, zone, run } = await watched();
    await opens(plus, { name: 'eu1', ip: '2001:db8::1', opened: NOW - 60 });
    await opens(plus, { name: 'eu2', ip: '203.0.113.9', opened: null });

    await run();

    expect(zone.of(HOST)).toHaveLength(2);
    expect(zone.of(HOST)).toEqual(
      expect.arrayContaining([address(RELAY_IP), address('2001:db8::1', 'AAAA')]),
    );
  });

  it('is written again only when the relays are others', async () => {
    const { plus, zone, run } = await watched();
    await run();
    zone.calls.length = 0;

    await run();
    const unchanged = [...zone.calls];
    await plus.db.prepare('UPDATE relays SET leaving_at = ?').bind(NOW).run();
    await opens(plus, { name: 'eu1', ip: '203.0.113.9', opened: NOW });
    await run();

    expect(unchanged).toEqual([expect.stringMatching(/^GET /)]);
    expect(zone.of(HOST)).toEqual([address('203.0.113.9')]);
  });

  it('stays as it is when no relay is in use or the zone does not answer', async () => {
    const { plus, zone, run } = await watched();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await run();
    const before = zone.of(HOST);

    await plus.db.prepare('UPDATE relays SET leaving_at = ?').bind(NOW).run();
    await run();
    await opens(plus, { name: 'eu1', ip: '203.0.113.9', opened: NOW });
    zone.status = 500;
    await run();

    expect(before).toEqual([address(RELAY_IP)]);
    expect(zone.of(HOST)).toEqual(before);
    expect(logged).toHaveBeenCalledOnce();
  });
});
