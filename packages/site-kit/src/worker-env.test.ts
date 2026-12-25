import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { workerContext } from './worker-env';

const PROBE = 'KROMA_SITE_KIT_PROBE';

process.env[PROBE] = 'ambient';

afterAll(() => {
  delete process.env[PROBE];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function contextIn(workerd: object) {
  vi.resetModules();
  vi.stubGlobal('KROMA_WORKERD', workerd);
  return (await import('./worker-env')).workerContext();
}

describe('workerContext', () => {
  it('stands in the ambient process environment when there is no workerd', async () => {
    const { env } = await workerContext();
    expect(env[PROBE]).toBe('ambient');
  });

  it('hands back one env object, so a cache keyed on its identity can hit', async () => {
    const first = await workerContext();
    const second = await workerContext();
    expect(second.env).toBe(first.env);
  });

  it('swallows a background failure rather than leaving it unhandled', async () => {
    const { waitUntil } = await workerContext();
    const seen: unknown[] = [];
    const onUnhandled = (err: unknown) => {
      seen.push(err);
    };
    process.on('unhandledRejection', onUnhandled);

    waitUntil(Promise.reject(new Error('cache put failed')));
    await new Promise((resolve) => setTimeout(resolve, 10));

    process.off('unhandledRejection', onUnhandled);
    expect(seen).toEqual([]);
  });

  it('hands back the bindings workerd itself carries, not the process environment', async () => {
    const bindings = { GITHUB_REPO: 'someone/fork' };
    const { env } = await contextIn({ env: bindings, waitUntil: () => undefined });
    expect(env).toBe(bindings);
    expect(env[PROBE]).toBeUndefined();
  });

  it("wires workerd's waitUntil, so a background put outlives the response", async () => {
    const held: Promise<unknown>[] = [];
    const { waitUntil } = await contextIn({
      env: {},
      waitUntil: (p: Promise<unknown>) => held.push(p),
    });

    const put = Promise.resolve('cached');
    waitUntil(put);
    expect(held).toEqual([put]);
  });

  it('swallows the background work workerd offers nowhere to hand it to', async () => {
    const { env, waitUntil } = await contextIn({});
    const seen: unknown[] = [];
    const onUnhandled = (err: unknown) => {
      seen.push(err);
    };
    process.on('unhandledRejection', onUnhandled);

    waitUntil(Promise.reject(new Error('cache put failed')));
    await new Promise((resolve) => setTimeout(resolve, 10));

    process.off('unhandledRejection', onUnhandled);
    expect(env).toEqual({});
    expect(seen).toEqual([]);
  });
});
