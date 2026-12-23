import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeDown } from '../billing/paid-licences';
import { selling, YEAR } from '../billing/test-support';
import { NOW, type Party, party, service } from '../test-support';

afterEach(() => vi.useRealTimers());

const BUYER = 'jo@home.test';
const TOKEN = /recover#([\w-]{43})/;

async function bought(tags: string[] = []) {
  const plus = await service();
  const stripe = selling(plus);
  stripe.customers.set('cus_1', BUYER);
  stripe.languages.set('cus_1', tags);
  const paid = { subscription: 'sub_1', customer: 'cus_1', server: null, renews: false } as const;
  const books = { db: plus.db, seed: plus.env.PASS_SEED };
  await writeDown(books, { ...paid, plan: 'plus-home', paidUntil: NOW + YEAR }, NOW);
  const recovered = async (): Promise<string> => {
    await plus.post('/v1/recovery', { email: BUYER, lang: 'en' });
    await plus.settled();
    const [, token] = TOKEN.exec(plus.letters.pop()?.text ?? '') ?? [];
    return (await (await plus.post('/v1/recovery/key', { token })).json()).key;
  };
  const activate = async (server: Party, key: string) => {
    const { status } = await plus.ask(server, { act: 'activate', key });
    await plus.settled();
    return status;
  };
  return { plus, stripe, recovered, activate };
}

describe('a licence that goes to another server', () => {
  it('has its buyer told, with the way to take it back', async () => {
    const { plus, recovered, activate } = await bought();
    const key = await recovered();
    await activate(await party(), key);

    await activate(await party(), key);

    expect(plus.letters).toEqual([
      expect.objectContaining({
        to: BUYER,
        subject: 'Your KROMA+ licence moved to another server',
        text: expect.stringContaining('Make a new key: https://kroma.tv/plus/recover\n'),
      }),
    ]);
  });

  it.each([
    [['fr-CH', 'en'], 'Votre licence KROMA+ est passée sur un autre serveur'],
    [['it', 'de-CH'], 'Deine Lizenz für KROMA+ ist jetzt auf einem anderen Server'],
    [['it'], 'Your KROMA+ licence moved to another server'],
  ])('writes to a buyer who reads %j in their language', async (tags, subject) => {
    const { plus, recovered, activate } = await bought(tags);
    const key = await recovered();
    await activate(await party(), key);

    await activate(await party(), key);

    expect(plus.letters.map((letter) => letter.subject)).toEqual([subject]);
  });

  it('is no news on its first server, nor on the one it is on', async () => {
    const { plus, recovered, activate } = await bought();
    const [key, server] = [await recovered(), await party()];

    await activate(server, key);
    await activate(server, key);

    expect(plus.letters).toEqual([]);
  });

  it('still goes when nobody can be written to', async () => {
    const { plus, stripe, recovered, activate } = await bought();
    const key = await recovered();
    await activate(await party(), key);
    stripe.customers.clear();

    const status = await activate(await party(), key);

    expect(status).toBe(200);
    expect(plus.letters).toEqual([]);
  });

  it('is told to nobody when it was given', async () => {
    const { plus, stripe, activate } = await bought();
    const { key } = await plus.grant('unlimited');
    await activate(await party(), key);

    await activate(await party(), key);

    expect(plus.letters).toEqual([]);
    expect(stripe.asked).toEqual([]);
  });
});

describe('a licence somebody else took', () => {
  it('comes back with a new key, however often it was moved', async () => {
    const { recovered, activate } = await bought();
    const stolen = await recovered();
    const thieves = await Promise.all(Array.from({ length: 5 }, party));
    await Promise.all(thieves.map((thief) => activate(thief, stolen)));
    expect(await activate(await party(), stolen)).toBe(429);

    const key = await recovered();

    expect(await activate(await party(), key)).toBe(200);
  });

  it('gets no other key from the server that has it before the buyer used theirs', async () => {
    const { plus, recovered, activate } = await bought();
    const [thief, server] = [await party(), await party()];
    await activate(thief, await recovered());
    const key = await recovered();

    const early = await plus.ask(thief, { act: 'key', ts: NOW + 5 * 60 });
    const released = await plus.ask(thief, { act: 'release', ts: NOW + 5 * 60 });

    expect([early.status, released.status]).toEqual([409, 409]);
    expect(await activate(server, key)).toBe(200);
  });

  it('gives its server a new key again a quarter of an hour later', async () => {
    const { plus, recovered, activate } = await bought();
    const server = await party();
    await activate(server, await recovered());
    await recovered();

    vi.setSystemTime((NOW + 15 * 60 + 1) * 1000);
    const later = await plus.ask(server, { act: 'key' });

    expect(later.status).toBe(200);
  });
});
