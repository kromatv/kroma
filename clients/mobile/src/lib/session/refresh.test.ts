import { createSessionScope, KromaApiError } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { signedInUser } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { armRefresh } from './refresh';

const MIA = signedInUser({ id: 'u1' });

function fakeClient(exchangeToken: () => Promise<{ token: string; user: User }>) {
  let handler: (() => Promise<string | undefined>) | undefined;
  const client = {
    session: createSessionScope(),
    accounts: { exchangeToken: vi.fn(exchangeToken) },
    setAuthToken: vi.fn(),
    setRefreshHandler: (fn: () => Promise<string | undefined>) => {
      handler = fn;
    },
  };
  const refresh = () => handler?.();
  return { client, refresh };
}

function hooks() {
  return { onUser: vi.fn(), onRefused: vi.fn() };
}

describe('re-exchanging the stored access token', () => {
  it('adopts the new bearer and the fresh user', async () => {
    const { client, refresh } = fakeClient(async () => ({ token: 'live', user: MIA }));
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    const token = await refresh();

    expect(token).toBe('live');
    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('device-token', undefined);
    expect(client.setAuthToken).toHaveBeenCalledWith('live');
    expect(h.onUser).toHaveBeenCalledWith(MIA);
    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('is asked once for all the requests refused together', async () => {
    const answer = deferred<{ token: string; user: User }>();
    const { client, refresh } = fakeClient(() => answer.promise);
    armRefresh(client, { accessToken: 'device-token' }, hooks());

    const refreshed = Promise.all([refresh(), refresh(), refresh()]);
    answer.resolve({ token: 'live', user: MIA });

    expect(await refreshed).toEqual(['live', 'live', 'live']);
    expect(client.accounts.exchangeToken).toHaveBeenCalledOnce();
  });

  it('waits for what must come before it', async () => {
    const relocked = deferred();
    const { client, refresh } = fakeClient(async () => ({ token: 'live', user: MIA }));
    armRefresh(client, { accessToken: 'device-token', after: relocked.promise }, hooks());

    const refreshed = refresh();
    await Promise.resolve();
    const early = client.accounts.exchangeToken.mock.calls.length;
    relocked.resolve();

    expect(await refreshed).toBe('live');
    expect(early).toBe(0);
  });

  it('spends the PIN checked on the phone, when the profile was opened with one', async () => {
    const { client, refresh } = fakeClient(async () => ({ token: 'live', user: MIA }));
    armRefresh(client, { accessToken: 'device-token', pin: '1234' }, hooks());

    await refresh();

    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('device-token', '1234');
  });

  it('keeps the session open while the server is unreachable', async () => {
    const { client, refresh } = fakeClient(async () => {
      throw new TypeError('Network request failed');
    });
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    const token = await refresh();

    expect(token).toBeUndefined();
    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('keeps the session open through a server outage', async () => {
    const { client, refresh } = fakeClient(async () => {
      throw new KromaApiError(503, 'unavailable');
    });
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    await refresh();

    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('ends the session when the profile asks for its PIN again', async () => {
    const { client, refresh } = fakeClient(async () => {
      throw new KromaApiError(401, 'pin required', { pinRequired: true });
    });
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    const token = await refresh();

    expect(token).toBeUndefined();
    expect(h.onRefused).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ body: { pinRequired: true } }),
    );
  });

  it('ends the session when the server tagged the token as dead', async () => {
    const { client, refresh } = fakeClient(async () => {
      throw new KromaApiError(403, 'refused', { tokenInvalid: true });
    });
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    await refresh();

    expect(h.onRefused).toHaveBeenCalledOnce();
  });
});
