import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventBus } from './bus';
import { createHostBase, type HostSource } from './host-base';

const navigate = vi.fn<(to: string) => void>();

function source(overrides: Partial<HostSource> = {}): HostSource {
  return {
    client: { baseUrl: 'https://kroma.test', authHeaders: () => ({ Authorization: 'Bearer tok' }) },
    user: { id: 'u1', permissions: ['settings.manage'] },
    t: (key, vars) => `${key}:${JSON.stringify(vars ?? null)}`,
    locale: 'fr',
    navigate,
    ...overrides,
  };
}

function answering(body: unknown, status = 200) {
  const fetch = vi.fn(() => Promise.resolve(Response.json(body, { status })));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  navigate.mockReset();
});

describe('createHostBase', () => {
  it('reads the api with the session bearer', async () => {
    const fetch = answering({ ok: true });
    const host = createHostBase(() => source(), createEventBus());

    await expect(host.api.get('/torrents')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith('https://kroma.test/api/torrents', {
      headers: { Authorization: 'Bearer tok' },
    });
  });

  it('lists the modules from the one endpoint', async () => {
    const fetch = answering([{ id: 'tv.kroma.vpn' }]);
    const host = createHostBase(() => source(), createEventBus());

    await expect(host.api.listModules()).resolves.toEqual([{ id: 'tv.kroma.vpn' }]);
    expect(fetch).toHaveBeenCalledWith('https://kroma.test/api/modules', expect.anything());
  });

  it('throws with the path and the status when the server refuses', async () => {
    answering(null, 503);
    const host = createHostBase(() => source(), createEventBus());

    await expect(host.api.get('/torrents')).rejects.toThrow('GET /api/torrents failed (503)');
  });

  it('answers for the account the source holds at the moment it is asked', () => {
    let current = source();
    const host = createHostBase(() => current, createEventBus());

    expect(host.auth.userId).toBe('u1');
    expect(host.auth.can('settings.manage')).toBe(true);
    expect(host.auth.can('users.manage')).toBe(false);
    current = source({ user: null });
    expect(host.auth.userId).toBeNull();
    expect(host.auth.can('settings.manage')).toBe(false);
  });

  it('translates with the text and number variables only', () => {
    const host = createHostBase(() => source(), createEventBus());

    expect(host.i18n.t('torrents.count', { n: 3, name: 'x', bad: {} })).toBe(
      'torrents.count:{"n":3,"name":"x"}',
    );
    expect(host.i18n.t('torrents.none')).toBe('torrents.none:null');
    expect(host.i18n.locale).toBe('fr');
  });

  it('follows a path through the shell and hands over its bus', () => {
    const bus = createEventBus();
    const host = createHostBase(() => source(), bus);

    host.nav.navigate('/admin/downloads');

    expect(navigate).toHaveBeenCalledWith('/admin/downloads');
    expect(host.bus).toBe(bus);
  });
});
