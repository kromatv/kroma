import { describe, expect, it } from 'vitest';
import {
  calls,
  headersOf,
  installHarness,
  stubFetch,
  unreadable,
} from '#admin/shared/module-api/module-api.fixture';
import { StoreModule } from '@kromatv/client/modules';
import {
  canUpdate,
  declaresNothing,
  matchesQuery,
  message,
} from '#admin/shared/module-api/module-api';
import {
  moduleApi,
  sessionToken,
  setSessionToken,
} from '#admin/shared/module-api/module-api.fixture';

const { adminApi } = moduleApi;

installHarness();

describe('adminApi', () => {
  it('GETs /api/admin<path> and parses the JSON body', async () => {
    stubFetch(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    const out = await adminApi<{ ok: number }>('/modules');
    expect(out).toEqual({ ok: 1 });
    expect(calls[0]?.url.endsWith('/api/admin/modules')).toBe(true);
  });

  it('adds a Bearer header when a session token is present', async () => {
    setSessionToken('tok123');
    expect(sessionToken()).toBe('tok123');
    stubFetch(new Response('{}', { status: 200 }));
    await adminApi('/modules');
    expect(headersOf(calls[0]?.init).Authorization).toBe('Bearer tok123');
  });

  it('omits the Authorization header when signed out', async () => {
    stubFetch(new Response('{}', { status: 200 }));
    await adminApi('/modules');
    expect(headersOf(calls[0]?.init).Authorization).toBeUndefined();
  });

  it('sets a JSON Content-Type only when there is a body', async () => {
    stubFetch(new Response('{}', { status: 200 }));
    await adminApi('/modules/x/config', { method: 'POST', body: JSON.stringify({ a: 1 }) });
    expect(headersOf(calls[0]?.init)['Content-Type']).toBe('application/json');

    calls.length = 0;
    stubFetch(new Response('{}', { status: 200 }));
    await adminApi('/modules');
    expect(headersOf(calls[0]?.init)['Content-Type']).toBeUndefined();
  });

  it('returns undefined for a 204 No Content', async () => {
    stubFetch(new Response(null, { status: 204 }));
    await expect(adminApi('/modules/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('throws the server message on a non-OK response', async () => {
    stubFetch(new Response('dependency conflict', { status: 409 }));
    await expect(adminApi('/modules/x/install', { method: 'POST' })).rejects.toThrow(
      'dependency conflict',
    );
  });

  it('reads the reason out of a JSON refusal', async () => {
    stubFetch(Response.json({ error: 'the registry is closed' }, { status: 503 }));

    const refused = adminApi('/modules');

    await expect(refused).rejects.toMatchObject({
      message: 'the registry is closed',
      status: 503,
      body: { error: 'the registry is closed' },
    });
  });

  it('falls back to a method/path/status message when the body is empty', async () => {
    stubFetch(new Response('', { status: 500 }));
    await expect(adminApi('/modules/x', { method: 'DELETE' })).rejects.toThrow(
      'DELETE /modules/x failed (500)',
    );
  });

  it('defaults the fallback verb to GET', async () => {
    stubFetch(new Response('', { status: 500 }));
    await expect(adminApi('/modules')).rejects.toThrow('GET /modules failed (500)');
  });

  it('still reports the status when the error body cannot be read', async () => {
    stubFetch(unreadable(502));
    await expect(adminApi('/modules')).rejects.toThrow('GET /modules failed (502)');
  });
});

describe('message', () => {
  it('takes an Error at its word and stringifies anything else', () => {
    expect(message(new Error('checksum mismatch'))).toBe('checksum mismatch');
    expect(message('plain string')).toBe('plain string');
    expect(message(404)).toBe('404');
    expect(message(null)).toBe('null');
  });
});

describe('matchesQuery', () => {
  const mod = { id: 'tv.kroma.torrents', name: 'Torrents', description: 'Download engine' };

  it('matches an empty or whitespace query', () => {
    expect(matchesQuery(mod, '')).toBe(true);
    expect(matchesQuery(mod, '   ')).toBe(true);
  });

  it('matches on id, name and description, case-insensitively', () => {
    expect(matchesQuery(mod, 'KROMA.TOR')).toBe(true);
    expect(matchesQuery(mod, 'torrents')).toBe(true);
    expect(matchesQuery(mod, 'download')).toBe(true);
    expect(matchesQuery(mod, 'vpn')).toBe(false);
  });

  it('treats a missing description as empty rather than matching everything', () => {
    expect(matchesQuery({ id: 'a', name: 'A', description: null }, 'engine')).toBe(false);
    expect(matchesQuery({ id: 'a', name: 'A' }, 'a')).toBe(true);
  });
});

describe('declaresNothing', () => {
  it('names a module with a process and no permissions', () => {
    expect(declaresNothing({ hasSidecar: true, permissions: undefined })).toBe(true);
  });

  it('spares a module that declares an empty block', () => {
    expect(declaresNothing({ hasSidecar: true, permissions: {} })).toBe(false);
  });

  it('spares a library, which runs nothing', () => {
    expect(declaresNothing({ hasSidecar: false, permissions: undefined })).toBe(false);
  });
});

const offered = (row: Record<string, unknown>) =>
  StoreModule.parse({
    id: 'tv.test.remote',
    name: 'Remote access',
    version: '1.1.0',
    description: 'Public HTTPS access',
    library: false,
    dependencies: {},
    optionalDependencies: {},
    contributes: [],
    consumes: [],
    updateAvailable: true,
    compatible: true,
    source: 'kroma',
    ...row,
  });

describe('canUpdate', () => {
  it('offers a newer version this server can take', () => {
    expect(canUpdate(offered({}))).toBe(true);
  });

  it('offers nothing for a module the catalog does not list', () => {
    expect(canUpdate(undefined)).toBe(false);
  });

  it('offers nothing when the newer version does not fit this server', () => {
    expect(canUpdate(offered({ compatible: false }))).toBe(false);
  });

  it('offers nothing when the installed version is the newest', () => {
    expect(canUpdate(offered({ updateAvailable: false }))).toBe(false);
  });
});
