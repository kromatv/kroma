import { Hono } from 'hono';
import { expect, it, vi } from 'vitest';
import { unhandled } from './unhandled';

it('logs what failed and answers without saying it', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = new Hono().get('/', () => {
    throw new Error('the database is down');
  });
  app.onError(unhandled('relay.unhandled'));

  const response = await app.request('/');

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: 'internal error' });
  expect(logged).toHaveBeenCalledWith(
    JSON.stringify({ event: 'relay.unhandled', message: 'Error: the database is down' }),
  );
});
