import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { sign, signingKey } from '../identity';
import worker from '../plus-worker';
import { DAY, haveRoom, NOW, RELAY, type Service, service, VECTORS } from '../test-support';
import { machineStore } from './machine-store';
import { relayStore } from './relay-store';
import { hetznerAnswers } from './test-support';

const MINUTE = 60;
const ZIP = { url: 'https://example.test/relay.tar.xz', sha256: 'a'.repeat(64) };

async function rented() {
  const hetzner = hetznerAnswers();
  const plus = await service();
  plus.env.HETZNER_TOKEN = 'a-token';
  plus.env.MOST_MACHINES = 1;
  plus.env.RELAY_PROGRAM = ZIP;
  await haveRoom(plus.db, 4);
  const later = async (secs: number) => {
    vi.setSystemTime((NOW + secs) * 1000);
    await worker.scheduled({ cron: '*/5 * * * *' }, plus.env);
  };
  return { plus, hetzner, later };
}

async function rows({ db }: Service) {
  const { results } = await db
    .prepare('SELECT name, ip, address, room_tb, opened_at, leaving_at FROM relays ORDER BY name')
    .all();
  return results;
}

const subjects = ({ letters }: Service) => letters.map(({ subject }) => subject);

it('counts what the relays carry on average, and nothing where no relay stands', async () => {
  const { db } = await service();
  const loadAfter = async (change: string) => {
    await db.prepare(change).run();
    return machineStore(db).load(NOW);
  };

  const oneOfTwo = await loadAfter(
    `INSERT INTO relays (name, address, ip, key, room_tb, opened_at, heard_at, bps)
      SELECT 'eu2', 'eu2:443', 'eu2', 'eu2', room_tb, opened_at, heard_at, 300 FROM relays`,
  );

  expect(oneOfTwo).toBe(150);
  expect(await loadAfter('DELETE FROM relays')).toBe(0);
});

describe('a relay of its own machine', () => {
  it('is set up when a plan on sale no longer fits, and told about', async () => {
    const { plus, hetzner, later } = await rented();

    await later(0);

    expect(hetzner.asked).toEqual([
      {
        name: 'eu1',
        location: 'nbg1',
        server_type: 'cpx02',
        image: 'ubuntu-24.04',
        user_data: expect.stringContaining('KROMA_RELAY_NAME=eu1\n'),
        labels: { 'made-by': 'kroma-plus' },
        public_net: { enable_ipv4: true, enable_ipv6: false },
      },
    ]);
    expect([...hetzner.tokens]).toEqual(['Bearer a-token']);
    expect((await rows(plus))[0]).toEqual({
      name: 'eu1',
      ip: '203.0.113.1',
      address: '203.0.113.1:443',
      room_tb: 17,
      opened_at: null,
      leaving_at: null,
    });
    expect(subjects(plus)).toEqual(['A server was rented for the relay: eu1']);
  });

  it('is told all it needs to run, in a script a shell can read', async () => {
    const { hetzner, later } = await rented();

    await later(0);

    const script = hetzner.asked[0]?.user_data ?? '';
    execFileSync('sh', ['-n'], { input: script });
    expect(script).toContain('KROMA_RELAY_ZONE=relay.test\n');
    expect(script).toContain(`KROMA_RELAY_ISSUERS=${VECTORS.issuer.public}\n`);
    expect(script).toContain('KROMA_RELAY_REPORTS=https://plus.kroma.tv/v1/relay/usage\n');
    expect(script).toContain("'https://plus.kroma.tv/v1/relay/program'");
    expect(script).not.toContain('undefined');
  });

  it('is used from its first report on, which it signs with the key it was given', async () => {
    const { plus, hetzner, later } = await rented();
    await later(0);
    const before = await relayStore(plus.db).inUse(NOW);
    const seed = /echo '(\S+)' \| base64 -d/.exec(hetzner.asked[0]?.user_data ?? '')?.[1] ?? '';
    const key = await relayStore(plus.db).keyOf('eu1');

    const payload = JSON.stringify({ batch: 'batch-01', ts: NOW, usage: [] });
    const signature = await sign(await signingKey(seed), 'usage', payload);
    const heard = await plus.post('/v1/relay/usage', { relay: 'eu1', payload, signature });

    expect(before.map(({ name }) => name)).toEqual([RELAY]);
    expect(heard.status).toBe(200);
    expect(await relayStore(plus.db).inUse(NOW)).toEqual([
      {
        name: 'eu1',
        address: '203.0.113.1:443',
        key,
        place: 'de',
        bps: 0,
        isThere: true,
        isSealed: true,
      },
      expect.objectContaining({ name: RELAY, isSealed: false }),
    ]);
  });
});

describe('the number of machines', () => {
  it('stays at none while there is room and little traffic', async () => {
    const { plus, hetzner, later } = await rented();
    await haveRoom(plus.db, 5);

    await later(0);

    expect(hetzner.asked).toEqual([]);
  });

  it('grows when the relays are busy, though there is room to sell', async () => {
    const { plus, hetzner, later } = await rented();
    await haveRoom(plus.db, 100);
    const relays = relayStore(plus.db);
    const carry = async (minute: number) =>
      relays.heard(RELAY, 100_000_000 * MINUTE, NOW + minute * MINUTE);

    await carry(1);
    await later(MINUTE);
    const atFirst = hetzner.asked.length;
    await Array.from({ length: 20 }, (_, minute) => minute + 2).reduce(
      async (before, minute) => before.then(async () => carry(minute)),
      Promise.resolve(),
    );
    await later(21 * MINUTE);

    expect(atFirst).toBe(0);
    expect(hetzner.asked).toHaveLength(1);
  });

  it('never goes over the most there may be', async () => {
    const { plus, hetzner, later } = await rented();
    await later(0);
    await relayStore(plus.db).heard('eu1', 0, NOW);
    await haveRoom(plus.db, 0);

    await later(2 * DAY);
    const one = hetzner.machines.map(({ name }) => name);
    plus.env.MOST_MACHINES = 2;
    await later(2 * DAY + 5 * MINUTE);
    await later(2 * DAY + 10 * MINUTE);

    expect(one).toEqual(['eu1']);
    expect(hetzner.machines.map(({ name }) => name)).toEqual(['eu1', 'eu2']);
  });

  it('is none without a token, a limit or a program', async () => {
    const { plus, hetzner, later } = await rented();

    plus.env.MOST_MACHINES = undefined;
    await later(0);
    plus.env.MOST_MACHINES = 1;
    plus.env.HETZNER_TOKEN = undefined;
    await later(5 * MINUTE);
    plus.env.HETZNER_TOKEN = 'a-token';
    plus.env.RELAY_PROGRAM = undefined;
    await later(10 * MINUTE);

    expect(hetzner.asked).toEqual([]);
  });
});

describe('a machine that cannot be had', () => {
  it('is asked for in the next place', async () => {
    const { hetzner, later } = await rented();
    hetzner.refusals = { nbg1: 'resource_unavailable' };

    await later(0);

    expect(hetzner.asked.map(({ location }) => location)).toEqual(['nbg1', 'fsn1']);
    expect(hetzner.machines).toHaveLength(1);
  });

  it('is asked for again a day later, and the reason is told', async () => {
    const { plus, hetzner, later } = await rented();
    hetzner.refusals = { nbg1: 'full', fsn1: 'full', hel1: 'resource_limit_exceeded' };
    const logged = vi.spyOn(console, 'error').mockReturnValue();

    await later(0);
    const [letter] = plus.letters;
    await later(5 * MINUTE);
    const today = hetzner.asked.length;
    hetzner.refusals = {};
    await later(DAY);

    expect(logged).toHaveBeenCalledTimes(1);
    expect(letter?.subject).toBe('No server for the relay: eu1');
    expect(letter?.text).toContain('resource_limit_exceeded');
    expect(today).toBe(3);
    expect(hetzner.machines.map(({ name }) => name)).toEqual(['eu2']);
  });

  it.each([
    [
      'a proxy answers for Hetzner',
      async () => new Response('Bad gateway', { status: 502 }),
      'Hetzner said: status 502',
    ],
    ['the call breaks off without a reason', vi.fn().mockRejectedValue(null), ''],
  ])('is told about when %s', async (_, making, reason) => {
    const { plus, later } = await rented();
    const answers = fetch;
    vi.stubGlobal('fetch', async (address: string, init: RequestInit) =>
      init.method === 'POST' ? making() : answers(address, init),
    );
    vi.spyOn(console, 'error').mockReturnValue();

    await later(0);

    const [letter] = plus.letters;
    expect(letter?.subject).toBe('No server for the relay: eu1');
    expect(/Hetzner said.*/.exec(letter?.text ?? '')?.[0] ?? '').toBe(reason);
  });

  it('is not made when it costs more than was agreed', async () => {
    const { plus, hetzner, later } = await rented();
    hetzner.price = '6.5100000000';
    vi.spyOn(console, 'error').mockReturnValue();

    await later(0);

    expect(hetzner.asked).toEqual([]);
    expect(plus.letters[0]?.text).toContain('no cpx02 for 6.5 EUR');
  });
});

describe('a machine nobody needs', () => {
  it('is given back when its relay never reported', async () => {
    const { plus, hetzner, later } = await rented();
    await later(0);

    await later(29 * MINUTE);
    const waiting = hetzner.machines.length;
    await later(30 * MINUTE);

    expect(waiting).toBe(1);
    expect(hetzner.machines).toEqual([]);
    expect(subjects(plus)).toContain('A new relay never answered: eu1');
  });

  it('is given back a day after its relay left, and not before', async () => {
    const { plus, hetzner, later } = await rented();
    await later(0);
    await relayStore(plus.db).heard('eu1', 0, NOW);
    await plus.db
      .prepare('UPDATE relays SET leaving_at = ?1')
      .bind(NOW + 60)
      .run();
    plus.env.MOST_MACHINES = 0;

    await later(DAY);
    const kept = hetzner.machines.length;
    await later(DAY + 60);

    expect(kept).toBe(1);
    expect(hetzner.machines).toEqual([]);
  });

  it('is found by its name when nobody heard that it was made', async () => {
    const { plus, hetzner, later } = await rented();
    await later(0);
    await plus.db
      .prepare("UPDATE relays SET ip = '', leaving_at = ?1 WHERE name = 'eu1'")
      .bind(NOW)
      .run();

    await later(5 * MINUTE);

    expect(hetzner.machines).toEqual([]);
  });

  it('is left alone when it is not in the books', async () => {
    const { hetzner, later } = await rented();
    hetzner.machines.push({ id: 90, name: 'somebody-else', ip: '203.0.113.90' });

    await later(0);

    expect(hetzner.machines).toHaveLength(1);
    expect(hetzner.asked).toEqual([]);
  });
});

describe('a relay that falls silent', () => {
  it('is told about once, and again when it does so another time', async () => {
    const { plus, later } = await rented();
    plus.env.HETZNER_TOKEN = undefined;

    await later(9 * MINUTE);
    const early = subjects(plus);
    await later(10 * MINUTE);
    await later(15 * MINUTE);
    const once = subjects(plus);
    await relayStore(plus.db).heard(RELAY, 0, NOW + DAY);
    await later(DAY + 10 * MINUTE);

    const silent = `A relay fell silent: ${RELAY}`;
    expect(early).toEqual([]);
    expect(once).toEqual([silent]);
    expect(subjects(plus)).toEqual([silent, silent]);
  });
});

describe('the program relays run', () => {
  it('is told in one line, its sum first', async () => {
    const plus = await service();
    const asked = async () => plus.app.request('/v1/relay/program', {}, plus.env);

    const none = await asked();
    plus.env.RELAY_PROGRAM = ZIP;
    const named = await asked();

    expect(none.status).toBe(404);
    expect(await named.text()).toBe(`${ZIP.sha256} ${ZIP.url}\n`);
  });
});
