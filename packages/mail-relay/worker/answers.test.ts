import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activationUrl } from './activation';
import worker from './index';
import { budgetKey } from './limits';
import {
  ADDRESS,
  activated,
  deny,
  marks,
  ORIGIN,
  OWNER,
  PUBLIC_URL,
  pendingFor,
  post,
  registered,
  SERVER_IP,
  type Server,
  signed,
  testEnv,
} from './test-support';

const DAY = Math.floor(Date.now() / 1000 / 86_400);
const MESSAGE = { to: ADDRESS, subject: 'Hello', text: `Open ${ORIGIN}/x`, html: '<p>x</p>' };

let env: ReturnType<typeof testEnv>;
let server: Server;

beforeEach(async () => {
  env = testEnv();
  server = await registered();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function answer(path: string, body: unknown) {
  const request = post(path, body, { 'cf-connecting-ip': SERVER_IP });
  const res = await worker.fetch(request, env);
  return { status: res.status, body: await res.json() };
}

const refused = (status: number, error: string) => ({ status, body: { error } });

const spend = (key: string, used: number) => env.COUNTERS.store.set(`${key}:${DAY}`, String(used));

const keyOf = (subject: string) => budgetKey(env.LIMIT_SECRET, subject);

const ban = async () => env.COUNTERS.store.set(`ban:${await keyOf(ORIGIN)}`, '1');

const send = async (payload: Record<string, unknown> = MESSAGE) =>
  answer('/v1/send', await signed(server, payload));

const ask = async (payload: Record<string, unknown> = {}) =>
  answer('/v1/activate', await signed(server, { to: OWNER, token: 'tok-1234567890', ...payload }));

const register = async (publicKey = server.publicKey) =>
  answer('/v1/register', { origin: ORIGIN, publicKey });

async function question() {
  const link = activationUrl(PUBLIC_URL, await pendingFor());
  return { to: OWNER, subject: 'x', text: `Open ${link}`, html: '<p>x</p>' };
}

describe('what /v1/send says when it refuses', () => {
  beforeEach(() => activated(env));

  it('names the caller’s limit before it reads who signed', async () => {
    env.SEND_IP = deny();

    expect(
      await answer('/v1/send', { instance: 'x', payload: '{}', signature: 'x'.repeat(86) }),
    ).toEqual(refused(429, 'too many sends'));
  });

  it('answers a forged request and a banned origin alike whatever they carry', async () => {
    const forged = { ...(await signed(server, MESSAGE)), signature: 'x'.repeat(86) };

    expect(await answer('/v1/send', forged)).toEqual(refused(401, 'invalid instance or signature'));
    await ban();
    expect(await send({})).toEqual(refused(403, 'this origin is shut out'));
  });

  it('names the first bad field, then a time that is not now', async () => {
    expect(await send({ ...MESSAGE, subject: '', ts: 1 })).toMatchObject({
      status: 400,
      body: { error: expect.stringMatching(/^subject: /) },
    });
    expect(await send({ ...MESSAGE, ts: 1 })).toEqual(refused(400, 'ts: not from about now'));
  });

  it('says it has no mail service before it judges the server', async () => {
    env.EMAIL = undefined;

    expect(await send()).toEqual(refused(503, 'email is not configured on this relay'));
  });

  it('closes an opted out mailbox before it counts the message', async () => {
    await marks(env).block(ORIGIN, ADDRESS);
    env.SEND_ADDR = deny();

    expect(await send()).toEqual(refused(410, 'address opted out'));
  });

  it('names each budget that is spent, in the order they are drawn', async () => {
    spend('send', 2000);
    expect(await send()).toEqual(refused(429, 'the relay is over its daily budget'));
    spend(`send:${await keyOf(ORIGIN)}`, 200);
    expect(await send()).toEqual(refused(429, 'this origin sent enough for today'));
    spend(`send:${await keyOf(ADDRESS)}`, 50);
    expect(await send()).toEqual(refused(429, 'too many messages for this address today'));
    env.SEND_ADDR = deny();
    expect(await send()).toEqual(refused(429, 'too many messages for this address'));
  });

  it('counts a message it then refuses for its content', async () => {
    expect(await send({ ...MESSAGE, text: 'https://evil.example' })).toEqual(
      refused(422, 'text: a link leads where this message may not'),
    );
    expect(env.COUNTERS.store.get(`send:${DAY}`)).toBe('1');
  });

  it('passes on what the mail service said, and keeps no trace of a delivery', async () => {
    vi.spyOn(console, 'error').mockReturnValue(undefined);
    const failing = Object.assign(new Error('no'), { code: 'E_RATE_LIMIT_EXCEEDED' });
    env.EMAIL = { send: () => Promise.reject(failing) };

    expect(await send()).toEqual(refused(429, 'the mail service is throttling'));
    expect(await marks(env).blocked(ORIGIN, ADDRESS)).toBe(false);
  });
});

describe('what a server nobody activated hears', () => {
  it('is that it needs an activation, before anything is counted', async () => {
    env.SEND_ADDR = deny();

    expect(await send()).toEqual(refused(403, 'activation required'));
    expect(await send({ ...MESSAGE, text: `${PUBLIC_URL}/confirm/v1.junk` })).toEqual(
      refused(403, 'activation required'),
    );
    expect(await send({ ...MESSAGE, text: 'no link at all' })).toEqual(
      refused(403, 'activation required'),
    );
  });

  it('is each question budget that is spent, in the order they are drawn', async () => {
    spend('ask', 500);
    expect(await send(await question())).toEqual(
      refused(429, 'the relay is over its daily budget'),
    );
    spend(`ask-to:${await keyOf(OWNER)}`, 3);
    expect(await send(await question())).toEqual(refused(429, 'this address was asked recently'));
    spend(`ask-from:${await keyOf(SERVER_IP)}`, 10);
    expect(await send(await question())).toEqual(
      refused(429, 'this caller asked enough for today'),
    );
  });

  it('never draws a question on the origin’s own budget', async () => {
    spend(`send:${await keyOf(ORIGIN)}`, 200);

    expect(await send(await question())).toEqual({ status: 200, body: { delivered: true } });
  });
});

describe('what /v1/activate says when it refuses', () => {
  it('names the limit, the signature, the ban, the field and the time, in that order', async () => {
    expect(await ask({ ts: 1 })).toEqual(refused(400, 'ts: not from about now'));
    expect(await ask({ token: 'short', ts: 1 })).toMatchObject({
      status: 400,
      body: { error: expect.stringMatching(/^token: /) },
    });
    await ban();
    expect(await ask({ token: 'short' })).toEqual(refused(403, 'this origin is shut out'));
    const forged = { ...(await signed(server, { to: OWNER })), signature: 'x'.repeat(86) };
    expect(await answer('/v1/activate', forged)).toEqual(
      refused(401, 'invalid instance or signature'),
    );
    env.ENROL_IP = deny();
    expect(await answer('/v1/activate', forged)).toEqual(
      refused(429, 'too many activation requests'),
    );
  });

  it('names the mailbox’s budget before the origin’s', async () => {
    spend(`ask:${await keyOf(ORIGIN)}`, 5);
    expect(await ask()).toEqual(refused(429, 'this origin asked enough for today'));
    spend(`ask:${await keyOf(OWNER)}`, 3);
    expect(await ask()).toEqual(refused(429, 'this address was asked recently'));
  });
});

describe('what /v1/register says when it refuses', () => {
  it('names the limit, the key, the ban and the challenge, in that order', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null)));

    expect(await register()).toEqual(
      refused(403, 'the origin did not answer the challenge with this key'),
    );
    await ban();
    expect(await register()).toEqual(refused(403, 'this origin is shut out'));
    expect(await register('A'.repeat(87))).toEqual(refused(400, 'publicKey: not a P-256 point'));
    env.ENROL_IP = deny();
    expect(await register('A'.repeat(87))).toEqual(refused(429, 'too many registrations'));
  });
});
