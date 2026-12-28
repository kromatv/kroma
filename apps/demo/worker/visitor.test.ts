import { describe, expect, it } from 'vitest';
import { cookieOf, newCopyName, type Visitor, visitorOf } from './visitor';

const KEY = 'a key of the tests';

const carrying = (cookie: string) =>
  new Request('https://demo.example/', { headers: { cookie: `theme=dark; ${cookie}` } });

async function given(visitor: Visitor): Promise<string> {
  return (await cookieOf(visitor, KEY)).split(';')[0] ?? '';
}

describe('visitorOf', () => {
  it.each<[string, Visitor]>([
    ['of a copy', { copy: newCopyName() }],
    ['who only watches', 'watcher'],
  ])('knows a visitor %s by the cookie it gave them', async (_, visitor) => {
    expect(await visitorOf(carrying(await given(visitor)), KEY)).toEqual(visitor);
  });

  it('knows nobody without a cookie', async () => {
    expect(await visitorOf(new Request('https://demo.example/'), KEY)).toBeNull();
    expect(await visitorOf(carrying('__Host-kroma-demo='), KEY)).toBeNull();
  });

  it('refuses the name of a copy that another put in the cookie', async () => {
    const cookie = await given({ copy: 'mine' });

    expect(await visitorOf(carrying(cookie.replace('mine', 'yours')), KEY)).toBeNull();
    expect(await visitorOf(carrying(cookie), 'another key')).toBeNull();
  });
});

describe('cookieOf', () => {
  it('keeps the cookie from scripts, from other sites and from plain HTTP', async () => {
    const cookie = await cookieOf('watcher', KEY);

    expect(cookie).toMatch(/^__Host-/);
    expect(cookie).toContain('Path=/; Secure; HttpOnly; SameSite=Lax');
  });
});

describe('newCopyName', () => {
  it('is 128 bits long, and another one each time', () => {
    expect(newCopyName()).toMatch(/^[0-9a-f]{32}$/);
    expect(newCopyName()).not.toBe(newCopyName());
  });
});
