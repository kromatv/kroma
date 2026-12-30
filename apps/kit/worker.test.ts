import { expect, it } from 'vitest';
import worker from './worker';

const env = {
  ASSETS: { fetch: async () => new Response('the workbench') },
  KEPT_FILES: {
    getWithMetadata: async (key: string) => ({
      value: key === 'assets/old-1.js' ? new Response('a story of before').body : null,
      metadata: { type: 'text/javascript' },
    }),
  },
};

const get = (path: string) => worker.fetch(new Request(`https://ui.kroma.tv${path}`), env);

it('gives a page of another version its files', async () => {
  const res = await get('/assets/old-1.js');

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('a story of before');
});

it('never answers for a script with the page', async () => {
  const res = await get('/assets/never-1.js');

  expect(res.status).toBe(404);
  expect(res.headers.get('cache-control')).toBe('no-store');
});

it('opens the workbench at any other address', async () => {
  expect(await (await get('/story/button/matrix')).text()).toBe('the workbench');
});
