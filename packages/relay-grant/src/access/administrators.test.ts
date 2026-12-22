import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { administrators } from './administrators';
import type { AccessSettings } from './config';
import { resetKeyCache } from './keys';
import { OWNER, ownerClaims, SETTINGS, team } from './test-support';

const app = new Hono<{ Bindings: AccessSettings; Variables: { administrator: string } }>()
  .use('*', administrators('test.access_denied'))
  .get('/', (c) => c.json({ who: c.get('administrator') }));

const open = (headers: Record<string, string>, settings: AccessSettings = SETTINGS) =>
  app.request('/', { headers }, settings);

async function assertion(): Promise<string> {
  const access = await team();
  vi.stubGlobal('fetch', access.certs);
  return access.sign(ownerClaims(Date.now()));
}

const logged = vi.fn();

beforeEach(() => {
  resetKeyCache();
  vi.spyOn(console, 'error').mockImplementation(logged);
});

describe('an administrators page', () => {
  it('opens for the assertion of a service call', async () => {
    const token = await assertion();

    const response = await open({ 'cf-access-jwt-assertion': token });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ who: OWNER });
    expect(response.headers.get('cache-control')).toBe('no-store, private');
  });

  it('opens for the cookie of a browser', async () => {
    const token = await assertion();

    const response = await open({ cookie: `a=1; CF_Authorization=${token}; b=2` });

    expect(response.status).toBe(200);
  });

  it('stays shut when nobody is configured', async () => {
    const token = await assertion();

    const response = await open({ 'cf-access-jwt-assertion': token }, {});

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'no administrator is configured' });
  });

  it('turns away a caller with no assertion, and logs why', async () => {
    const response = await open({ cookie: 'CF_AppSession=1' });

    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store, private');
    expect(logged).toHaveBeenCalledWith(
      JSON.stringify({ event: 'test.access_denied', reason: 'no access assertion' }),
    );
  });
});
