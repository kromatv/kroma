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

  it('sends whoever opens its address to the page about KROMA+', async () => {
    const plus = await service();

    const response = await worker.fetch(get('/'), plus.env);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://kroma.tv/plus');
  });

  it('offers nothing else', async () => {
    const plus = await service();
    const app = createApp((env) => d1Store(env.PLUS_DB));

    const response = await app.request('/v1/licences', {}, plus.env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not found' });
  });

  it('is asked again over HTTPS when it was asked in the clear', async () => {
    const plus = await service();
    const headers = { 'x-forwarded-proto': 'http' };

    const response = await worker.fetch(
      new Request('http://plus.kroma.tv/v1/plans?x=1', { headers }),
      plus.env,
    );

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://plus.kroma.tv/v1/plans?x=1');
  });

  it('forgets on its schedule what is old enough, and nothing newer', async () => {
    const plus = await service();
    const { id } = await plus.grant('plus-home');
    await plus.report('batch-01', { [id]: 5 });
    await plus.store.countMove(id, NOW + 40 * DAY, { what: 'server', since: NOW, most: 1 });
    const moves = async () => (await plus.db.prepare('SELECT at FROM moves').all()).results;
    const used = async () => (await plus.store.metered([id], '2000-01-01'))[0]?.usedBytes;

    vi.setSystemTime((NOW + 60 * DAY) * 1000);
    await worker.scheduled({}, plus.env);
    const recent = [await used(), await moves()];
    vi.setSystemTime((NOW + 70 * DAY) * 1000);
    await worker.scheduled({}, plus.env);

    const kept = [{ at: NOW + 40 * DAY }];
    expect(recent).toEqual([5, kept]);
    expect([await used(), await moves()]).toEqual([0, kept]);
  });
});
