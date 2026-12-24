import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_PATH, provesOrigin } from './challenge';
import { keypair, sign } from './test-support';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function answering(privateKey: CryptoKey | null, status = 200, body?: string) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      const nonce = new URL(String(url)).searchParams.get('nonce') ?? '';
      const answer =
        body ??
        JSON.stringify({
          nonce,
          signature: privateKey ? await sign(privateKey, nonce) : 'x'.repeat(86),
        });
      return new Response(answer, { status });
    }),
  );
  return calls;
}

describe('proving an origin', () => {
  it('asks a public origin to sign a fresh nonce at the fixed path, following no redirect', async () => {
    const { publicKey, privateKey } = await keypair();
    const calls = answering(privateKey);

    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(true);
    expect(calls[0]?.url.startsWith(`https://kroma.example${CHALLENGE_PATH}?nonce=`)).toBe(true);
    expect(calls[0]?.init.redirect).toBe('manual');
  });

  it('takes a private origin at its word without asking', async () => {
    const { publicKey } = await keypair();
    const calls = answering(null);

    expect(await provesOrigin('http://192.168.1.20:4040', publicKey)).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('refuses an answer signed by another key, a wrong nonce, or no answer', async () => {
    const { publicKey } = await keypair();
    const other = await keypair();

    answering(other.privateKey);
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
    answering(null, 200, JSON.stringify({ nonce: 'stale', signature: 'x'.repeat(86) }));
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
    answering(null, 404);
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
    answering(null, 200, 'not json');
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
  });

  it('refuses an answer it would have to buffer, and one that never comes', async () => {
    const { publicKey } = await keypair();

    answering(null, 200, 'x'.repeat(5000));
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('unreachable'))),
    );
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
  });

  it('refuses an answer with no body at all, and one a proxy redirects', async () => {
    const { publicKey } = await keypair();
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null)));
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);

    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 302 })));
    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
  });

  it('takes an answer that arrives in pieces, up to its ceiling', async () => {
    const { publicKey, privateKey } = await keypair();
    const answer = async (url: string) => {
      const nonce = new URL(url).searchParams.get('nonce') ?? '';
      const text = JSON.stringify({ nonce, signature: await sign(privateKey, nonce) }).padEnd(1024);
      return new Response(new Blob([text.slice(0, 40), text.slice(40)]).stream());
    };
    vi.stubGlobal('fetch', answer);

    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(true);
  });

  it('asks nothing when the key is no key', async () => {
    const asked = vi.fn();
    vi.stubGlobal('fetch', asked);

    expect(await provesOrigin('https://kroma.example', 'A'.repeat(87))).toBe(false);
    expect(asked).not.toHaveBeenCalled();
  });

  it('gives up on an origin that does not answer in time', async () => {
    const { publicKey } = await keypair();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'fetch',
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
          vi.advanceTimersByTime(5000);
        }),
    );

    expect(await provesOrigin('https://kroma.example', publicKey)).toBe(false);
  });
});
