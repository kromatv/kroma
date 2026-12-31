import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ask } from './ask';

function answering(text: string, status = 200) {
  const fetching = vi.fn<typeof fetch>(async () => new Response(text, { status }));
  vi.stubGlobal('fetch', fetching);
  return fetching;
}

it('reads an answer through its schema', async () => {
  const fetching = answering('{"title":"Paper Boats"}');

  const { title } = await ask('http://localhost/api/film', z.object({ title: z.string() }));

  expect(title).toBe('Paper Boats');
  expect(fetching.mock.calls[0]?.[1]?.method).toBe('GET');
});

it('sends a body, and who is asking', async () => {
  const fetching = answering('{}');

  await ask('http://localhost/api/list', z.unknown(), { token: 'pass', body: { id: 1 } });

  expect(fetching.mock.calls[0]?.[1]).toMatchObject({
    method: 'POST',
    headers: { authorization: 'Bearer pass' },
    body: '{"id":1}',
  });
});

it('takes no answer for nothing', async () => {
  answering('');

  await expect(ask('http://localhost/api/end', z.null())).resolves.toBeNull();
});

it('repeats the words of a refusal', async () => {
  answering('not yours', 403);

  await expect(ask('http://localhost/api/film', z.unknown())).rejects.toThrow(
    'GET http://localhost/api/film: HTTP 403 not yours',
  );
});
