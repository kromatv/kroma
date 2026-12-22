import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { bounded } from './bounded';

const MAX = 10;

const app = new Hono()
  .use('*', bounded(MAX))
  .get('/', (c) => c.text('read'))
  .post('/', async (c) => c.text(await c.req.text()));

function post(headers: Record<string, string>) {
  return app.request('/', { method: 'POST', headers, body: 'x'.repeat(MAX) });
}

describe('bounded', () => {
  it('lets through a body of exactly the limit', async () => {
    const response = await post({ 'content-length': String(MAX) });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('x'.repeat(MAX));
  });

  it.each(['11', '-1', '1.5', 'ten'])('refuses a declared length of %s', async (length) => {
    const response = await post({ 'content-length': length });

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'body too large' });
  });

  it('refuses a body whose length it was not told', async () => {
    const response = await post({});

    expect(response.status).toBe(411);
    expect(await response.json()).toEqual({ error: 'content-length required' });
  });

  it('asks no length of a request that carries no body', async () => {
    const read = await app.request('/');
    const head = await app.request('/', { method: 'HEAD' });

    expect(read.status).toBe(200);
    expect(head.status).toBe(200);
  });
});
