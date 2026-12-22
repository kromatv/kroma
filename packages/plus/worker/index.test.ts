import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { createApp } from './index';
import { d1Store } from './store';
import { DAY, NOW, service } from './test-support';

afterEach(() => vi.useRealTimers());

const get = (path: string) => new Request(`https://plus.kroma.tv${path}`);

describe('the service', () => {
  it('is healthy when it reaches its database and can sign', async () => {
    const plus = await service();

    const response = await worker.fetch(get('/health'), plus.env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('says it failed without saying how', async () => {
    const plus = await service();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await worker.fetch(get('/health'), { ...plus.env, PASS_SEED: 'short' });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'internal error' });
    expect(logged).toHaveBeenCalledOnce();
  });

  it('offers nothing else', async () => {
    const plus = await service();
    const app = createApp((env) => d1Store(env.PLUS_DB));

    const response = await app.request('/v1/licences', {}, plus.env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not found' });
  });

  it('sweeps on its schedule', async () => {
    const plus = await service();
    const { key, id } = await plus.grant('plus-10');
    await plus.report('batch-01', { [id]: 5 });
    vi.setSystemTime((NOW + 70 * DAY) * 1000);

    await worker.scheduled({}, plus.env);

    expect(key).toMatch(/^KROMA-/);
    expect((await plus.store.metered([id], '2000-01-01'))[0]?.usedBytes).toBe(0);
  });
});
