import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { jsonBody } from './json-body';

const app = new Hono().post('/', jsonBody(z.strictObject({ name: z.string() })), (c) =>
  c.json({ hello: c.req.valid('json').name }),
);

function post(body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('jsonBody', () => {
  it('hands the route a body that matches the schema', async () => {
    const response = await post({ name: 'kroma' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ hello: 'kroma' });
  });

  it('refuses a body that does not, naming the field and not the value', async () => {
    const response = await post({ name: 42 });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'name: Invalid input: expected string, received number',
    });
  });
});
