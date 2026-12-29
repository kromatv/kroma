import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemStorage } from './storage.fixture';
import { createSessionScope } from './token';

const { sessionToken, setSessionToken, sharedTokenExchange } = createSessionScope();

beforeEach(() => {
  (globalThis as { localStorage?: Storage }).localStorage = new MemStorage() as unknown as Storage;
});
afterEach(() => {
  delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe('the in-memory session bearer', () => {
  it('is never persisted: it starts empty, is set, and clears again', () => {
    expect(sessionToken()).toBeUndefined();
    setSessionToken('short-lived');
    expect(sessionToken()).toBe('short-lived');
    expect(
      (globalThis as { localStorage: Storage }).localStorage.getItem('kroma.session'),
    ).toBeNull();
    setSessionToken(undefined);
    expect(sessionToken()).toBeUndefined();
  });
});

describe('the age of the bearer', () => {
  it('counts from the moment a new one is held', () => {
    vi.useFakeTimers({ now: 0 });
    const scope = createSessionScope();
    scope.setSessionToken('first');

    vi.advanceTimersByTime(3000);
    scope.setSessionToken('first');
    const kept = scope.bearerAge();
    scope.setSessionToken('second');
    vi.advanceTimersByTime(500);

    expect([kept, scope.bearerAge()]).toEqual([3000, 500]);
  });

  it('is nothing without one', () => {
    vi.useFakeTimers({ now: 5000 });

    expect(createSessionScope().bearerAge()).toBe(0);
  });
});

let resolveFn: (v: { token: string; user: unknown }) => void = () => {};

let release: (v: { token: string; user: string }) => void = () => {};

describe('sharedTokenExchange', () => {
  it('leaves the newer in-flight exchange alone when a nested one settles', async () => {
    let nested: Promise<{ token: string; user: string }> | undefined;

    const outer = sharedTokenExchange<string>('ada', () => {
      nested = sharedTokenExchange<string>('ada', async () => ({ token: 'inner', user: 'i' }));
      return new Promise<{ token: string; user: string }>((r) => {
        release = r;
      });
    });

    await expect(nested).resolves.toEqual({ token: 'inner', user: 'i' });

    const joined = sharedTokenExchange<string>('ada', async () => ({ token: 'never', user: 'n' }));
    expect(joined).toBe(outer);

    release({ token: 'outer', user: 'o' });
    await expect(outer).resolves.toEqual({ token: 'outer', user: 'o' });
  });

  it('never hands one account the answer another one waits for', async () => {
    const scope = createSessionScope();

    const ada = scope.sharedTokenExchange('ada', async () => ({ token: 'a', user: 'ada' }));
    const lea = scope.sharedTokenExchange('lea', async () => ({ token: 'l', user: 'lea' }));

    await expect(ada).resolves.toEqual({ token: 'a', user: 'ada' });
    await expect(lea).resolves.toEqual({ token: 'l', user: 'lea' });
  });

  it('coalesces overlapping exchanges into one, then allows a fresh one after settle', async () => {
    const exchange = vi.fn(
      () => new Promise<{ token: string; user: unknown }>((r) => (resolveFn = r)),
    );

    const p1 = sharedTokenExchange('ada', exchange);
    const p2 = sharedTokenExchange('ada', exchange);
    expect(p1).toBe(p2);
    expect(exchange).toHaveBeenCalledTimes(1);

    resolveFn({ token: 'tok', user: { id: 'u1' } });
    await p1;

    void sharedTokenExchange('ada', exchange);
    expect(exchange).toHaveBeenCalledTimes(2);
  });
});

it('coalesces within one owner and never shares an exchange across owners', async () => {
  const a = createSessionScope();
  const b = createSessionScope();
  const resolvers: Array<(value: { token: string; user: string }) => void> = [];
  const exchange = vi.fn(
    () =>
      new Promise<{ token: string; user: string }>((resolve) => {
        resolvers.push(resolve);
      }),
  );
  const first = a.sharedTokenExchange('ada', exchange);
  expect(a.sharedTokenExchange('ada', exchange)).toBe(first);
  const second = b.sharedTokenExchange('ada', exchange);
  expect(second).not.toBe(first);
  expect(exchange).toHaveBeenCalledTimes(2);
  resolvers[0]?.({ token: 'a', user: 'alice' });
  resolvers[1]?.({ token: 'b', user: 'bob' });
  await expect(first).resolves.toEqual({ token: 'a', user: 'alice' });
  await expect(second).resolves.toEqual({ token: 'b', user: 'bob' });
});

describe('currentExchange', () => {
  it('offers the settled answer while the bearer it minted is the one in use', async () => {
    const scope = createSessionScope();

    await scope.sharedTokenExchange('ada', async () => ({ token: 'minted', user: 'ada' }));
    scope.setSessionToken('minted');

    expect(scope.currentExchange()).toEqual({ token: 'minted', user: 'ada' });
  });

  it('offers nothing once another bearer replaces the one it minted', async () => {
    const scope = createSessionScope();
    await scope.sharedTokenExchange('ada', async () => ({ token: 'minted', user: 'ada' }));
    scope.setSessionToken('minted');

    scope.setSessionToken('replaced');
    scope.setSessionToken('minted');

    expect(scope.currentExchange()).toBeUndefined();
  });

  it('offers nothing before the settled bearer is adopted', async () => {
    const scope = createSessionScope();

    await scope.sharedTokenExchange('ada', async () => ({ token: 'minted', user: 'ada' }));

    expect(scope.currentExchange()).toBeUndefined();
  });

  it('leaves a refresh asking the server again', async () => {
    const scope = createSessionScope();
    const exchange = vi.fn(async () => ({ token: 'minted', user: 'ada' }));
    await scope.sharedTokenExchange('ada', exchange);
    scope.setSessionToken('minted');

    await scope.sharedTokenExchange('ada', exchange);

    expect(exchange).toHaveBeenCalledTimes(2);
  });
});

describe('exchangeUnderway', () => {
  it('settles with the exchange whether it is answered or refused, and is gone after', async () => {
    const scope = createSessionScope();
    const before = scope.exchangeUnderway();

    const refused = scope.sharedTokenExchange('ada', () => Promise.reject(new Error('refused')));
    const underway = scope.exchangeUnderway();

    expect(before).toBeUndefined();
    await expect(refused).rejects.toThrow('refused');
    await expect(underway).resolves.toBeUndefined();
    expect(scope.exchangeUnderway()).toBeUndefined();
  });
});
