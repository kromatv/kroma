import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { DAY, NOW, type Party, party, type Service } from '../test-support';
import { ACCOUNT, askName, type Holder, holder, recordsFor, ZONE } from './test-support';

const HOST = `max.${ZONE}`;
const YEAR = 365 * DAY;

afterEach(() => vi.useRealTimers());

type Asker = Pick<Holder, 'plus' | 'server'>;

async function choose(plus: Service, server: Party, name: string | null) {
  const response = await plus.ask(server, { act: 'name', name });
  return { status: response.status, ...(await response.json()) };
}

/** What each of these names is answered, one after the other. */
function inTurn({ plus, server }: Asker, names: readonly (string | null)[]) {
  return names.reduce<Promise<unknown[]>>(async (before, name) => {
    const answers = await before;
    const { status, error } = await choose(plus, server, name);
    return [...answers, error ?? status];
  }, Promise.resolve([]));
}

async function another({ plus }: Holder) {
  const server = await party();
  const { key, id } = await plus.grant('plus-home');
  await plus.ask(server, { act: 'activate', key });
  return { server, id };
}

async function nightOf(plus: Service, at: number) {
  vi.setSystemTime(at * 1000);
  await worker.scheduled({}, plus.env);
}

const hostsOf = (pass: string) =>
  JSON.parse(Buffer.from(pass.split('.')[1] ?? '', 'base64url').toString()).hosts;

describe('a server whose owner chose a name', () => {
  it('is told its host, and shows the relay a pass for it', async () => {
    const { plus, server } = await holder();

    const { relay, licence } = await choose(plus, server, 'max');

    expect(relay.host).toBe(HOST);
    expect(hostsOf(relay.pass)).toEqual([HOST]);
    expect(licence.name).toBe('max');
  });

  it('keeps the host it had until it asks a certificate for the new one', async () => {
    const { plus, zone, server, host } = await holder();
    await askName(plus, server);
    await choose(plus, server, 'max');
    const before = [zone.of(host), zone.of(HOST)];

    vi.setSystemTime((NOW + 1) * 1000);
    const response = await askName(plus, server, { host: HOST });

    expect(before).toEqual([recordsFor(host, ACCOUNT), []]);
    expect(await response.json()).toEqual({ host: HOST, wait: 30 });
    expect(zone.of(host)).toEqual([]);
    expect(zone.of(HOST)).toEqual(recordsFor(HOST, ACCOUNT));
  });

  it('goes back to its own when the name is taken away', async () => {
    const { plus, zone, server, host } = await holder();
    await choose(plus, server, 'max');
    await askName(plus, server, { host: HOST });

    const { relay, licence } = await choose(plus, server, null);
    const between = zone.of(HOST);
    vi.setSystemTime((NOW + 1) * 1000);
    await askName(plus, server, { host });

    expect(relay).not.toHaveProperty('host');
    expect(licence.name).toBeNull();
    expect(between).toEqual([]);
    expect(zone.of(host)).toEqual(recordsFor(host, ACCOUNT));
  });

  it('has no other host certified than its own two', async () => {
    const held = await holder();
    const { plus, zone, server } = held;
    const other = await another(held);
    await choose(plus, other.server, 'lea');
    const unnamed = await askName(plus, server, { host: `null.${ZONE}` });
    await choose(plus, server, 'max');

    const hosts = [`lea.${ZONE}`, 'max.example.net', `a.${HOST}`, ZONE, ''];
    const responses = await Promise.all(hosts.map((host) => askName(plus, server, { host })));

    expect([unnamed, ...responses].map(({ status }) => status)).toEqual(Array(6).fill(403));
    expect(await responses[0]?.json()).toEqual({ error: 'not-its-name' });
    expect(zone.calls).toEqual([]);
  });

  it('gives it to the server the licence moves to', async () => {
    const { plus, zone, server, key } = await holder();
    const next = await party();
    await choose(plus, server, 'max');
    await askName(plus, server, { host: HOST });

    const { relay } = await (await plus.ask(next, { act: 'activate', key })).json();
    const between = zone.of(HOST);
    const account = `${ACCOUNT}1`;
    await askName(plus, next, { host: HOST, account });
    await plus.ask(server, { act: 'pass' });
    const refused = await askName(plus, server, { host: HOST });

    expect(relay.host).toBe(HOST);
    expect(between).toEqual([]);
    expect(refused.status).toBe(403);
    expect(zone.of(HOST)).toEqual(recordsFor(HOST, account));
  });

  it('is answered like any other when it holds no licence', async () => {
    const { plus } = await holder();

    const answered = await choose(plus, await party(), 'max');

    expect(answered).toEqual({ status: 200, relay: null, licence: null });
  });
});

describe('a name', () => {
  it('is refused when it is none, or one that is kept back', async () => {
    const held = await holder();

    expect(await inTurn(held, ['Max', 'login', 'x'.repeat(64)])).toEqual([
      'name-invalid',
      'name-refused',
      'not-signed',
    ]);
  });

  it('has one owner', async () => {
    const held = await holder();
    const other = await another(held);
    await choose(held.plus, other.server, 'max');

    expect(await inTurn(held, ['max'])).toEqual(['name-taken']);
  });

  it('goes to one of two who ask for it at the same moment', async () => {
    const held = await holder();
    const other = await another(held);

    const answers = await Promise.all(
      [held.server, other.server].map((server) => choose(held.plus, server, 'max')),
    );

    expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 409]);
    expect(answers.find(({ status }) => status === 409)?.error).toBe('name-taken');
  });

  it('changes three times a month, whatever was refused or asked again', async () => {
    const held = await holder();
    const other = await another(held);
    await choose(held.plus, other.server, 'tom');

    const answers = await inTurn(held, ['max', 'max', 'login', 'tom', 'lea', null, 'max']);
    vi.setSystemTime((NOW + 30 * DAY + 1) * 1000);
    const later = await inTurn(held, ['max']);

    expect(answers).toEqual([
      200,
      200,
      'name-refused',
      'name-taken',
      200,
      200,
      'renamed-too-often',
    ]);
    expect(later).toEqual([200]);
  });

  it('is not counted among the servers a licence went to', async () => {
    const { plus, server, key } = await holder();
    await inTurn({ plus, server }, ['max', 'lea', 'tom']);
    const servers = await Promise.all(Array.from({ length: 4 }, party));

    const moves = await Promise.all(
      servers.map((next) => plus.ask(next, { act: 'activate', key })),
    );

    expect(moves.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
  });

  it('stays closed to the others for a year after its owner left it', async () => {
    const held = await holder();
    const { plus, server } = held;
    const other = await another(held);
    await inTurn(held, ['max', 'lea']);

    await nightOf(plus, NOW + YEAR);
    const lastNight = await choose(plus, other.server, 'max');
    await nightOf(plus, NOW + YEAR + 1);
    const free = await choose(plus, other.server, 'max');

    expect(lastNight.error).toBe('name-taken');
    expect(free.status).toBe(200);
    expect((await choose(plus, server, 'max')).error).toBe('name-taken');
  });

  it('may be taken back by its owner meanwhile', async () => {
    const held = await holder();

    expect(await inTurn(held, ['max', null, 'max'])).toEqual([200, 200, 200]);
  });

  it('stays closed for a year after the licence ended, and leads nowhere', async () => {
    const held = await holder(NOW + DAY);
    const { plus, zone, server } = held;
    const other = await another(held);
    await choose(plus, server, 'max');
    await askName(plus, server, { host: HOST });

    await nightOf(plus, NOW + DAY + YEAR);
    const lastNight = await choose(plus, other.server, 'max');
    const shown = zone.of(HOST);
    await nightOf(plus, NOW + DAY + YEAR + 1);
    const free = await choose(plus, other.server, 'max');

    expect(lastNight.error).toBe('name-taken');
    expect(shown).toEqual([]);
    expect(free.status).toBe(200);
  });
});
