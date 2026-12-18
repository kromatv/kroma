import { KromaApiError } from '@kromatv/client';
import { describe, expect, it, vi } from 'vitest';
import { armRefresh } from './refresh';

function fakeClient(exchangeToken: () => Promise<{ token: string; user: { id: string } }>) {
  let handler: (() => Promise<string | undefined>) | undefined;
  const client = {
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
    const { client, refresh } = fakeClient(async () => ({ token: 'live', user: { id: 'u1' } }));
    const h = hooks();
    armRefresh(client, { accessToken: 'device-token' }, h);

    const token = await refresh();

    expect(token).toBe('live');
    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('device-token', undefined);
    expect(client.setAuthToken).toHaveBeenCalledWith('live');
    expect(h.onUser).toHaveBeenCalledWith({ id: 'u1' });
    expect(h.onRefused).not.toHaveBeenCalled();
  });

  it('spends the PIN checked on the phone, when the profile was opened offline', async () => {
    const { client, refresh } = fakeClient(async () => ({ token: 'live', user: { id: 'u1' } }));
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
    expect(h.onRefused).toHaveBeenCalledOnce();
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
