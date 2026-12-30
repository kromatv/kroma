import { expect, it } from 'vitest';
import worker from './worker';

const env = {
  KEPT_FILES: {
    getWithMetadata: async (key: string) => ({
      value: key === 'assets/old-1.js' ? new Response('the page of before').body : null,
      metadata: { type: 'text/javascript' },
    }),
  },
};

const get = (path: string) => worker.fetch(new Request(`https://open.kroma.tv${path}`), env);

it('gives a page of another version its script', async () => {
  const res = await get('/assets/old-1.js');

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('the page of before');
});

it.each(['/assets/never-1.js', '/join'])(
  'has nothing at %s, and says so each time',
  async (path) => {
    const res = await get(path);

    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
  },
);
