import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it, vi } from 'vitest';
import { quietly, unhandled } from './unhandled';

function failing(failure: Error) {
  const app = new Hono().get('/', () => {
    throw failure;
  });
  app.onError(unhandled('relay.unhandled'));
  return app.request('/');
}

describe('unhandled', () => {
  it('logs what failed and answers without saying it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await failing(new Error('the database is down'));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'internal error' });
    expect(logged).toHaveBeenCalledWith(
      JSON.stringify({ event: 'relay.unhandled', message: 'Error: the database is down' }),
    );
  });

  it('leaves a refusal its own answer', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await failing(new HTTPException(403, { message: 'Forbidden' }));

    expect(response.status).toBe(403);
    expect(await response.text()).toBe('Forbidden');
    expect(logged).not.toHaveBeenCalled();
  });
});

describe('quietly', () => {
  it.each([
    [Object.assign(new Error('to jo@home.test'), { code: 'E_RECIPIENT' }), 'E_RECIPIENT'],
    [new TypeError('to jo@home.test'), 'TypeError'],
  ])('logs the kind of failure and nothing it says', async (failure, kind) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await quietly('relay.mail', Promise.reject(failure));

    expect(logged).toHaveBeenCalledWith(JSON.stringify({ event: 'relay.mail', kind }));
  });

  it('logs nothing of what went well', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await quietly('relay.mail', Promise.resolve('sent'));

    expect(logged).not.toHaveBeenCalled();
  });
});
