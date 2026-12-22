import { OWNER, ownerClaims, resetKeyCache, SETTINGS, team } from '@kromatv/relay-grant/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { DAY, NOW, type Party, party, type Service, service } from '../test-support';

const ORIGIN = 'https://plus.kroma.tv';
const KEY = /KROMA(-[0-9A-Z]{5}){5}/;

let plus: Service;
let token: string;

beforeEach(async () => {
  resetKeyCache();
  plus = await service();
  const access = await team();
  vi.stubGlobal('fetch', access.certs);
  token = await access.sign(ownerClaims(NOW * 1000));
  Object.assign(plus.env, SETTINGS);
});

afterEach(() => vi.useRealTimers());

const textOf = async (response: Response) => (await response.text()).replaceAll(/\s+/g, ' ');

const read = (headers: Record<string, string> = { 'cf-access-jwt-assertion': token }) =>
  worker.fetch(new Request(`${ORIGIN}/operator`, { headers }), plus.env);

function submit(path: string, fields: Record<string, string>, origin = ORIGIN) {
  const body = new URLSearchParams(fields).toString();
  const headers = {
    'cf-access-jwt-assertion': token,
    'content-type': 'application/x-www-form-urlencoded',
    'content-length': String(body.length),
    origin,
  };
  return worker.fetch(new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body }), plus.env);
}

async function licensed(): Promise<{ id: string; server: Party }> {
  const server = await party();
  const { key, id } = await plus.grant('plus-10', NOW + DAY);
  await plus.ask(server, { act: 'activate', key, accounts: 3 });
  return { id, server };
}

async function standing(server: Party) {
  const response = await plus.ask(server, { act: 'pass', accounts: 3 });
  return (await response.json()).licence.standing;
}

describe('the operator page', () => {
  it('shows what each licence used, the one that used most first', async () => {
    const [quiet, busy] = [await licensed(), await licensed()];
    await plus.report('batch-01', { [quiet.id]: 1_000, [busy.id]: 250 * 1024 ** 3 });

    const response = await read();
    const page = await textOf(response);

    expect(response.status).toBe(200);
    expect(page.indexOf(busy.id)).toBeLessThan(page.indexOf(quiet.id));
    expect(page).toContain('250 GB of 1 TB');
    expect(page).toContain('3 of 10 accounts');
    expect(page).toContain('100 Mb/s');
    expect(page).toContain('paid until 2027-01-16');
    expect(page).toContain(OWNER);
  });

  it('says which licences are bought and which one Stripe will charge again', async () => {
    const { id } = await licensed();
    await plus.db
      .prepare("UPDATE licences SET customer = 'cus_1', renews = 1 WHERE id = ?1")
      .bind(id)
      .run();

    const page = await textOf(await read());

    expect(page).toContain('renews on 2027-01-16, cus_1');
  });

  it('says why a licence is slowed, blocked or over', async () => {
    const full = await licensed();
    await plus.report('batch-01', { [full.id]: 1024 ** 4 });
    await plus.grant('plus-25', 0);
    await plus.grant('unlimited');

    const page = await textOf(await read());

    expect(page).toContain('4 Mb/s, the month is used up');
    expect(page).toContain('not renewed');
    expect(page).toContain('no limit');
    expect(page).toContain('on no server, for life');
  });

  it('has no meter to fill and no hold to lift for a licence without limits', async () => {
    await plus.grant('unlimited');

    const page = await textOf(await read());

    expect(page).toContain('<p>0 B</p>');
    expect(page).toContain('Accounts not counted yet');
    expect(page).not.toContain('class="meter"');
    expect(page).not.toContain('Let go');
    expect(page).not.toContain('The licence key');
  });

  it('runs no script and loads nothing', async () => {
    const response = await read();
    const policy = response.headers.get('content-security-policy') ?? '';
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('script-src');
    expect(await response.text()).toContain(`<style nonce="${nonce}">`);
  });

  it('is shut to anyone Cloudflare Access did not name', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await read({});

    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain('licence');
  });
});

describe('a licence given by hand', () => {
  it('has a key that works, shown once, and a note that cannot carry markup', async () => {
    const response = await submit('/operator/licences', {
      plan: 'unlimited',
      note: '<script>alert(1)</script>',
      until: '',
    });
    const page = await textOf(response);
    const key = KEY.exec(page)?.[0];
    const activated = await plus.ask(await party(), { act: 'activate', key, accounts: 900 });

    expect(response.status).toBe(200);
    expect(page).not.toContain('<script>');
    expect(await textOf(await read())).not.toMatch(KEY);
    expect((await activated.json()).licence).toMatchObject({ plan: 'unlimited', paidUntil: null });
  });

  it('goes by its note, and by its id without one', async () => {
    await submit('/operator/licences', { plan: 'plus-10', note: 'A friend', until: '' });
    await submit('/operator/licences', { plan: 'plus-25', note: '', until: '' });

    const page = await textOf(await read());

    expect(page).toMatch(/<h2>A friend<\/h2> <p class="dim"> lic_[\w-]+, plus-10,/);
    expect(page).toMatch(/<h2>lic_[\w-]+<\/h2> <p class="dim"> plus-25,/);
  });

  it('ends on the day it was given until', async () => {
    await submit('/operator/licences', { plan: 'plus-10', note: '', until: '2028-01-31' });

    expect(await textOf(await read())).toContain('paid until 2028-01-31');
  });

  it.each([
    { plan: 'plus-1000', note: '', until: '' },
    { plan: 'plus-10', note: '', until: 'tomorrow' },
    { plan: 'plus-10', note: 'x'.repeat(501), until: '' },
  ])('is refused as %o', async (fields) => {
    const response = await submit('/operator/licences', fields);

    expect(response.status).toBe(400);
    expect(await plus.store.metered([], '2000-01-01')).toEqual([]);
  });
});

describe('a licence somebody abuses', () => {
  it('is slowed with a reason its server reads, then let go', async () => {
    const { id, server } = await licensed();
    const path = `/operator/licences/${id}/hold`;

    const slowed = await submit(path, { act: 'slow', megabits: '2.5', reason: 'Resold access' });
    const during = await standing(server);
    const page = await textOf(await read());
    await submit(path, { act: 'release', reason: '', megabits: '4' });

    expect(slowed.status).toBe(303);
    expect(slowed.headers.get('location')).toBe('/operator');
    expect(during).toEqual({
      state: 'slowed',
      bps: 2_500_000,
      why: 'operator',
      reason: 'Resold access',
    });
    expect(page).toContain('2.5 Mb/s, Resold access');
    expect(page).toContain('Let go');
    expect((await standing(server)).state).toBe('active');
  });

  it('is blocked', async () => {
    const { id, server } = await licensed();

    await submit(`/operator/licences/${id}/hold`, { act: 'block', reason: 'Resold access' });

    expect(await standing(server)).toEqual({ state: 'blocked', reason: 'Resold access' });
    expect(await textOf(await read())).toMatch(/Blocked.*Resold access.*Let go/);
  });

  it.each<Record<string, string>>([
    { act: 'block', reason: ' ' },
    { act: 'slow', megabits: '0', reason: 'Resold access' },
    { act: 'slow', megabits: 'fast', reason: 'Resold access' },
    { act: 'delete', reason: 'Resold access' },
  ])('is not touched by %o', async (fields) => {
    const { id, server } = await licensed();

    const response = await submit(`/operator/licences/${id}/hold`, fields);

    expect(response.status).toBe(400);
    expect((await standing(server)).state).toBe('active');
  });

  it('is not touched from another site', async () => {
    const { id, server } = await licensed();
    const fields = { act: 'block', reason: 'Resold access' };

    const response = await submit(`/operator/licences/${id}/hold`, fields, 'https://evil.test');

    expect(response.status).toBe(403);
    expect((await standing(server)).state).toBe('active');
  });
});

describe('a lost key', () => {
  it('is replaced, and the server that uses the licence keeps it', async () => {
    const { id, server } = await licensed();

    const page = await (await submit(`/operator/licences/${id}/key`, {})).text();
    const kept = await standing(server);
    const key = KEY.exec(page)?.[0];
    const moved = await plus.ask(await party(), { act: 'activate', key, accounts: 1 });

    expect(kept.state).toBe('active');
    expect(moved.status).toBe(200);
  });
});
