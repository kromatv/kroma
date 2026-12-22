import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeDown } from '../billing/paid-licences';
import type { Paid } from '../billing/subscriptions';
import { selling, YEAR } from '../billing/test-support';
import type { Lang } from '../mail/words';
import { DAY, deny, NOW, party, service } from '../test-support';
import { d1Links } from './links';

afterEach(() => vi.useRealTimers());

const BUYER = 'Jo@home.test';
const PAID: Paid = {
  subscription: 'sub_1',
  customer: 'cus_1',
  server: null,
  plan: 'plus-10',
  paidUntil: NOW + YEAR,
  renews: false,
};
const LINK = /https:\/\/kroma\.tv\/plus\/recover#([\w-]{43})/g;

const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

async function desk() {
  const plus = await service();
  const stripe = selling(plus);
  stripe.customers.set('cus_1', BUYER);
  const buy = (paid: Partial<Paid> = {}) =>
    writeDown({ db: plus.db, seed: plus.env.PASS_SEED }, { ...PAID, ...paid }, NOW);
  const lose = async (email = BUYER, lang: Lang = 'en') => {
    const response = await plus.post('/v1/recovery', { email, lang });
    await plus.settled();
    return { status: response.status, body: await response.json() };
  };
  const tokens = () =>
    plus.letters.flatMap(({ text }) => [...text.matchAll(LINK)].map(([, token]) => token));
  const spend = async (token = tokens().at(-1)) => {
    const response = await plus.post('/v1/recovery/key', { token });
    return { status: response.status, body: await response.json() };
  };
  const activate = async (key: string) =>
    (await plus.ask(await party(), { act: 'activate', key, accounts: 4 })).status;
  return { plus, stripe, buy, lose, tokens, spend, activate };
}

describe('a lost key', () => {
  it('is replaced by one the letter leads to, and stops working', async () => {
    const { buy, lose, spend, activate } = await desk();
    await buy();
    await lose();
    const first = await spend();
    await lose();

    const { status, body } = await spend();

    expect(status).toBe(200);
    expect(body).toEqual({ key: expect.stringMatching(/^KROMA-/) });
    expect(await activate(first.body.key)).toBe(404);
    expect(await activate(body.key)).toBe(200);
  });

  it('leaves the server that has the licence its licence', async () => {
    const { plus, buy, lose, spend } = await desk();
    const server = await party();
    await buy({ server: server.publicKey });
    await lose();

    await spend();

    const pass = await plus.ask(server, { act: 'pass', accounts: 4 });
    expect((await pass.json()).licence).toMatchObject({ plan: 'plus-10', paidUntil: NOW + YEAR });
  });

  it('is asked for with the address in any case, and sent to the one that paid', async () => {
    const { plus, buy, lose } = await desk();
    await buy();

    await lose('JO@HOME.test');

    expect(plus.letters.map(({ to }) => to)).toEqual([BUYER]);
  });

  it.each(['someone@home.test', 'o@home.test'])(
    'says the same to %s, who bought nothing, and sends nothing',
    async (email) => {
      const { plus, buy, lose } = await desk();
      await buy();
      const known = await lose();
      plus.letters.length = 0;

      const unknown = await lose(email);

      expect(unknown).toEqual(known);
      expect(unknown).toEqual({ status: 202, body: {} });
      expect(plus.letters).toEqual([]);
    },
  );

  it('of a licence that ended is not replaced', async () => {
    const { plus, buy, lose } = await desk();
    await buy({ paidUntil: NOW });

    await lose();

    expect(plus.letters).toEqual([]);
  });

  it('of a licence whose renewal is late is', async () => {
    const { plus, buy, lose } = await desk();
    await buy({ paidUntil: NOW, renews: true });

    await lose();

    expect(plus.letters).toHaveLength(1);
  });

  it('of one licence among several is found by its number of accounts', async () => {
    const { plus, stripe, buy, lose, tokens } = await desk();
    stripe.customers.set('cus_2', BUYER.toLowerCase());
    await buy();
    await buy({ customer: 'cus_2', subscription: 'sub_2', plan: 'plus-25' });

    await lose();

    expect(plus.letters).toHaveLength(1);
    expect(plus.letters[0]?.text).toMatch(/Accounts: 10\nMake a new key: .+\n\nAccounts: 25\n/);
    expect(new Set(tokens()).size).toBe(2);
  });

  it('is asked for by the site and by no network too often', async () => {
    const { plus, buy, lose } = await desk();
    await buy();
    plus.env.CALLER_LIMIT = deny();

    const { status } = await lose();

    expect(status).toBe(429);
    expect(plus.letters).toEqual([]);
  });

  it('gets no letter while nothing is on sale', async () => {
    const { plus, buy, lose } = await desk();
    await buy();
    plus.env.STRIPE_KEY = undefined;

    const { status } = await lose();

    expect(status).toBe(202);
    expect(plus.letters).toEqual([]);
  });

  it('is answered for when the payment provider fails, which is logged without the address', async () => {
    const { lose } = await desk();
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    vi.stubGlobal('fetch', async () => Response.json({}, { status: 503 }));

    const { status } = await lose();

    expect(status).toBe(202);
    expect(logged).toHaveBeenCalledWith('{"event":"plus.recovery","kind":"Error"}');
  });
});

describe('a link that makes a new key', () => {
  it('works once', async () => {
    const { buy, lose, tokens, spend } = await desk();
    await buy();
    await lose();
    const [token] = tokens();
    await spend(token);

    const again = await spend(token);

    expect(again).toEqual({ status: 404, body: { error: 'spent' } });
  });

  it('works for an hour', async () => {
    const { buy, lose, tokens, spend } = await desk();
    await buy();
    await lose();
    await lose();
    const [early, late] = tokens();
    wait(3600);

    const { status } = await spend(late);

    expect(early).not.toBe(late);
    expect(status).toBe(404);
  });

  it('ends the ones sent before it', async () => {
    const { buy, lose, tokens, spend } = await desk();
    await buy();
    await lose();
    await lose();
    const [early, late] = tokens();
    wait(3599);
    const { status } = await spend(late);

    const older = await spend(early);

    expect(status).toBe(200);
    expect(older.status).toBe(404);
  });

  it('is sent three times a day at most', async () => {
    const { plus, buy, lose } = await desk();
    await buy();
    await lose();
    await lose();
    await lose();
    await lose();
    expect(plus.letters).toHaveLength(3);
    wait(DAY);

    await lose();

    expect(plus.letters).toHaveLength(4);
  });

  it('is kept as a hash, for a day', async () => {
    const { plus, buy, lose, tokens } = await desk();
    const kept = async () =>
      (await plus.db.prepare('SELECT hash FROM recoveries').all()).results.length;
    await buy();
    await lose();
    const dump = await plus.db.prepare('SELECT * FROM recoveries').all();

    await d1Links(plus.db).prune(NOW + DAY - 1);
    const before = await kept();
    await d1Links(plus.db).prune(NOW + DAY);

    expect(JSON.stringify(dump)).not.toContain(tokens()[0]);
    expect([before, await kept()]).toEqual([1, 0]);
  });
});
