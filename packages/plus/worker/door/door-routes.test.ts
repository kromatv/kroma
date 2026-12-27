import { b64url } from '@kromatv/relay-grant';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY, NOW, type Service, service } from '../test-support';
import {
  askedBy,
  DOOR,
  type Device,
  device,
  enter,
  invited,
  knows,
  send,
  visit,
} from './test-support';

let plus: Service;
let phone: Device;

beforeEach(async () => {
  plus = await service();
  phone = await device();
});

const page = (cookie: string) => visit(plus, '/operator', { cookie });

const join = (token: string, { id, publicKey }: Device) =>
  send(plus, {
    path: `${DOOR}/join`,
    fields: { invitation: token, credential: JSON.stringify({ id, response: { publicKey } }) },
  });

const at = (secs: number) => vi.setSystemTime(secs * 1000);

describe('signing in', () => {
  it('opens the page to a passkey the service knows, for half a day', async () => {
    await knows(plus, phone);

    const cookie = await enter(plus, phone);
    const early = await page(cookie);
    at(NOW + DAY / 2);
    const late = await page(cookie);

    expect(cookie).toMatch(/^__Host-operator=v1\./);
    expect(early.status).toBe(200);
    expect(late.status).toBe(303);
  });

  it('leaves a cookie no script and no other site can use', async () => {
    await knows(plus, phone);
    const { challenge } = await askedBy(plus);

    const response = await send(plus, {
      path: DOOR,
      fields: { credential: await phone.sign({ challenge }) },
    });

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/operator');
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict$/);
  });

  it('asks this site’s own passkeys, unlocked by their owner, for a signature', async () => {
    const asked = await askedBy(plus);

    expect(asked).toMatchObject({ rpId: 'plus.kroma.tv', userVerification: 'required' });
  });

  it.each([
    ['another site asked', { origin: 'https://plus.kroma.tv.evil.example' }],
    ['another site’s key made', { host: 'evil.example' }],
    ['nobody unlocked the device for', { flags: 0x01 }],
    ['nobody was there for', { flags: 0x04 }],
    ['made a passkey instead', { type: 'webauthn.create' }],
    ['nobody here asked for', { challenge: b64url(new Uint8Array(32)) }],
  ])('is refused to an answer %s', async (_what, changed) => {
    await knows(plus, phone);
    const { challenge } = await askedBy(plus);

    const credential = await phone.sign({ challenge, ...changed });
    const response = await send(plus, { path: DOOR, fields: { credential } });

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('is refused to a stranger’s passkey, and to one that names a passkey it is not', async () => {
    await knows(plus, phone);
    const stranger = await device();
    const { challenge } = await askedBy(plus);
    const theirs = await stranger.sign({ challenge });

    const unknown = await send(plus, { path: DOOR, fields: { credential: theirs } });
    const credential = theirs.replace(stranger.id, phone.id);
    const forged = await send(plus, { path: DOOR, fields: { credential } });

    expect([unknown.status, forged.status]).toEqual([401, 401]);
  });

  it('is refused to an answer that took more than five minutes', async () => {
    await knows(plus, phone);
    const { challenge } = await askedBy(plus);
    const credential = await phone.sign({ challenge });
    at(NOW + 5 * 60);

    const response = await send(plus, { path: DOOR, fields: { credential } });

    expect(response.status).toBe(401);
  });

  it.each([
    'not json',
    '{}',
    JSON.stringify({
      id: 'x',
      response: { clientDataJSON: '*', authenticatorData: '', signature: '' },
    }),
  ])('is refused to %s', async (credential) => {
    const response = await send(plus, { path: DOOR, fields: { credential } });

    expect(response.status).toBe(401);
    expect(await response.text()).toContain('This passkey does not open the page.');
  });

  it('is refused to an answer with a part that does not read', async () => {
    await knows(plus, phone);
    const { challenge } = await askedBy(plus);
    const good = JSON.parse(await phone.sign({ challenge }));
    const broken = [
      ['signature', []],
      ['signature', [0x30, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]],
      ['signature', [0x30, 0x23, 0x02, 0x21, ...Array(33).fill(1)]],
      ['clientDataJSON', [0x7b]],
      ['authenticatorData', []],
    ] as const;

    const statuses = await Promise.all(
      broken.map(async ([part, bytes]) => {
        const response = { ...good.response, [part]: b64url(Uint8Array.from(bytes)) };
        const credential = JSON.stringify({ ...good, response });
        return (await send(plus, { path: DOOR, fields: { credential } })).status;
      }),
    );

    expect(statuses).toEqual(broken.map(() => 401));
  });

  it('is refused to a form another site sent', async () => {
    await knows(plus, phone);
    const { challenge } = await askedBy(plus);
    const credential = await phone.sign({ challenge });

    const response = await send(plus, {
      path: DOOR,
      fields: { credential },
      headers: { origin: 'https://evil.example' },
    });

    expect(response.status).toBe(403);
  });

  it('ends when the operator leaves, and everywhere once the passkey is removed', async () => {
    await knows(plus, phone);
    const cookie = await enter(plus, phone);

    const left = await send(plus, { path: `${DOOR}/leave`, headers: { cookie } });
    await plus.db.prepare('DELETE FROM passkeys').run();
    const removed = await page(cookie);

    expect(left.headers.get('set-cookie')).toMatch(/^__Host-operator=; Max-Age=0/);
    expect(removed.status).toBe(303);
  });

  it('cannot be done with a challenge instead of a session', async () => {
    const { challenge } = await askedBy(plus);

    const response = await page(`__Host-operator=${atob(challenge)}`);

    expect(response.status).toBe(303);
  });
});

describe('an invitation', () => {
  it('lets one passkey in, which then signs in', async () => {
    await invited(plus, 'a-token', NOW + DAY);
    const second = await device();

    const joined = await join('a-token', phone);
    const again = await join('a-token', second);

    expect(joined.status).toBe(303);
    expect((await page(await enter(plus, phone))).status).toBe(200);
    expect(again.status).toBe(400);
    expect(await enter(plus, second)).toBe('');
  });

  it('that is over, or that nobody made, lets nobody in', async () => {
    await invited(plus, 'a-token', NOW);

    const over = await join('a-token', phone);
    const made = await join('another', phone);

    expect([over.status, made.status]).toEqual([400, 400]);
    expect(await enter(plus, phone)).toBe('');
  });

  it('is not spent on a key that is not one', async () => {
    await invited(plus, 'a-token', NOW + DAY);

    const broken = await join('a-token', { ...phone, publicKey: 'AAAA' });
    const empty = await send(plus, { path: `${DOOR}/join` });
    const good = await join('a-token', phone);

    expect([broken.status, empty.status, good.status]).toEqual([400, 400, 303]);
  });

  it('asks the device for a key it keeps and unlocks by itself', async () => {
    const asked = await askedBy(plus, `${DOOR}/join`);

    expect(asked).toMatchObject({
      rp: { id: 'plus.kroma.tv' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
  });
});

it('runs its own script and loads nothing', async () => {
  const response = await visit(plus, DOOR);
  const policy = response.headers.get('content-security-policy') ?? '';
  const nonce = /script-src 'nonce-([^']+)'/.exec(policy)?.[1];

  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(await response.text()).toContain(`<script nonce="${nonce}">`);
});
