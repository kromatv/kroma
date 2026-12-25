import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonCall } from './json-call';
import { replies } from './replies.fixture';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const busy = () => Response.json({ why: 'busy' }, { status: 503 });

const call = {
  url: 'https://api.example.test/v1/things',
  init: vi.fn(async () => ({ method: 'GET' })),
  retryable: (status: number) => status === 503,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('jsonCall', () => {
  it('waits longer after each busy answer, and builds the request again', async () => {
    const fetcher = replies(busy(), busy(), Response.json({ id: 1 }));

    const answer = await jsonCall(fetcher, call);

    expect(answer).toEqual({ ok: true, status: 200, body: { id: 1 } });
    expect(vi.mocked(delay).mock.calls).toEqual([[2000], [4000]]);
    expect(call.init).toHaveBeenCalledTimes(3);
  });

  it('gives back the fourth busy answer', async () => {
    const fetcher = replies(busy(), busy(), busy(), busy());

    expect(await jsonCall(fetcher, call)).toEqual({
      ok: false,
      status: 503,
      body: { why: 'busy' },
    });
  });

  it('gives back a refusal at once', async () => {
    const fetcher = replies(Response.json({ why: 'no' }, { status: 403 }));

    expect(await jsonCall(fetcher, call)).toEqual({ ok: false, status: 403, body: { why: 'no' } });
    expect(delay).not.toHaveBeenCalled();
  });

  it('reads an empty answer as an empty object', async () => {
    const fetcher = replies(new Response(null, { status: 204 }));

    expect(await jsonCall(fetcher, call)).toEqual({ ok: true, status: 204, body: {} });
  });

  it('reads an answer of four megabytes', async () => {
    const text = 'a'.repeat(4 * 1024 * 1024 - 2);

    expect((await jsonCall(replies(Response.json(text)), call)).body).toBe(text);
  });

  it('refuses an answer over four megabytes', async () => {
    const fetcher = replies(new Response(' '.repeat(4 * 1024 * 1024 + 1)));

    await expect(jsonCall(fetcher, call)).rejects.toThrow(
      'api.example.test answered 4194305 bytes, more than 4194304',
    );
  });
});
