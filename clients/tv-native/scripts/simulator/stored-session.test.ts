import { signedInUser } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { storedSession } from './stored-session';

const DEMO = { server: 'https://tv.test', account: 'Demo', password: 'secret' };

function answerWith(body: unknown, status = 200) {
  const fetched = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('storedSession', () => {
  it('signs in and returns what the TV app keeps on disk', async () => {
    const fetched = answerWith({ token: 't', accessToken: 'access', user: signedInUser() });

    const file = await storedSession(DEMO);

    expect(fetched).toHaveBeenCalledWith(
      new URL('https://tv.test/api/auth/login'),
      expect.objectContaining({ body: '{"email":"Demo","password":"secret"}' }),
    );
    expect(file).toContain('access');
    expect(file).toContain('https://tv.test');
  });

  it('says which server refused', async () => {
    answerWith({}, 401);

    await expect(storedSession(DEMO)).rejects.toThrow(
      'https://tv.test did not sign Demo in: HTTP 401',
    );
  });
});
