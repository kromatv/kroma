import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { answersAt } from './own-address';

const AWAY = 'https://films.example.com';

const server = (address: () => Promise<{ url: string | null }>) =>
  fakeClient({ server: { address } });

describe('an address of the server in use', () => {
  it.each([AWAY, `${AWAY}/`, 'HTTPS://Films.Example.com:443'])(
    'is the one it says it has away from home, %s',
    async (url) => {
      expect(
        await answersAt(
          server(() => Promise.resolve({ url })),
          AWAY,
        ),
      ).toBe(true);
    },
  );

  it.each([null, '', 'films', 'http://films.example.com', 'https://films.example.com:8443'])(
    'is no other than that one, %s',
    async (url) => {
      expect(
        await answersAt(
          server(() => Promise.resolve({ url })),
          AWAY,
        ),
      ).toBe(false);
    },
  );

  it('is unknown when the server is out of reach', async () => {
    const down = server(() => Promise.reject(new TypeError('Network request failed')));

    expect(await answersAt(down, AWAY)).toBe(false);
  });

  it('is unknown when the server keeps silent for three seconds', async () => {
    vi.useFakeTimers();
    const address = vi.fn(
      (opts?: { signal?: AbortSignal }) =>
        new Promise<never>((_, reject) => {
          opts?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    const asked = answersAt(fakeClient({ server: { address } }), AWAY);

    await vi.advanceTimersByTimeAsync(3000);

    expect(await asked).toBe(false);
  });
});
