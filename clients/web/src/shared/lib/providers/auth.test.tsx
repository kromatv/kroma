// @vitest-environment jsdom

import {
  type AuthResult,
  InviteToken,
  loadAccounts,
  loadSession,
  saveSession,
  type StoredSession,
  UserId,
} from '@kromatv/client/accounts';
import { recordingClient } from '@kromatv/client/test';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './auth';
import type { AuthValue } from './auth-context';
import { WebRuntimeProvider } from './web-runtime';
import { createWebTestRuntime } from './web-runtime.fixture';

const router = vi.hoisted(() => ({ invalidate: vi.fn(async () => undefined) }));
const passkey = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useRouter: () => router }));
vi.mock('#web/shared/lib/accounts/webauthn', () => ({ getPasskey: passkey.get }));

interface Answer {
  ok?: boolean;
  status?: number;
  json?: unknown;
}

const KEPT = ['a title of the account in use'];

const user = {
  id: UserId.parse('u1'),
  email: 'ada@kroma.tv',
  username: 'ada',
  permissions: ['playback'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};
const SIGNED_IN: AuthResult = { token: 'session-1', accessToken: 'access-1', user };
const REMEMBERED: StoredSession = { accessToken: 'access-1', user };
const REFUSED: Answer = { ok: false, status: 401, json: { error: 'refused' } };

function browser(answers: Record<string, Answer> = {}) {
  const { client, calls } = recordingClient((url) => {
    const path = new URL(url).pathname.replace('/api', '');
    return answers[path] ?? { json: path === '/auth/token' ? SIGNED_IN : {} };
  });
  const runtime = createWebTestRuntime(client);
  runtime.queryClient.setQueryData(KEPT, 'cached');
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <WebRuntimeProvider value={runtime}>
      <AuthProvider>{children}</AuthProvider>
    </WebRuntimeProvider>
  );
  const { result } = renderHook(() => useAuth(), { wrapper });
  return {
    auth: result,
    client,
    sent: (path: string) => calls.filter((call) => call.path === path).map((call) => call.body),
    cached: () => runtime.queryClient.getQueryState(KEPT),
  };
}

type Browser = ReturnType<typeof browser>;

async function openBrowser(answers?: Record<string, Answer>): Promise<Browser> {
  const opened = browser(answers);
  await waitFor(() => expect(opened.auth.current.ready).toBe(true));
  return opened;
}

function expectSignedIn({ auth, client, cached }: Browser) {
  expect(auth.current.user?.username).toBe('ada');
  expect(client.sessionToken).toBe('session-1');
  expect(loadSession()?.accessToken).toBe('access-1');
  expect(router.invalidate).toHaveBeenCalledTimes(1);
  expect(cached()?.isInvalidated).toBe(true);
}

function expectStillSignedOut({ auth, client, cached }: Browser) {
  expect(auth.current.user).toBeNull();
  expect(client.hasAuth).toBe(false);
  expect(loadSession()).toBeNull();
  expect(router.invalidate).not.toHaveBeenCalled();
  expect(cached()?.isInvalidated).toBe(false);
}

beforeEach(() => {
  localStorage.clear();
  router.invalidate.mockClear();
  passkey.get.mockReset();
});

afterEach(cleanup);

describe('signing in with a password', () => {
  it('opens the session and asks again for what the page shows', async () => {
    const page = await openBrowser({ '/auth/login': { json: SIGNED_IN } });

    await act(() => page.auth.current.login('ada@kroma.tv', 'secret'));

    expect(page.sent('/auth/login')).toEqual([{ email: 'ada@kroma.tv', password: 'secret' }]);
    expectSignedIn(page);
  });

  it('hands a refusal to the form and signs nobody in', async () => {
    const page = await openBrowser({ '/auth/login': REFUSED });

    await expect(page.auth.current.login('ada@kroma.tv', 'wrong')).rejects.toThrow();

    expectStillSignedOut(page);
  });
});

describe('signing in with a passkey', () => {
  const START = { json: { ceremonyId: 'c1', options: { publicKey: { challenge: 'YQ' } } } };
  const CREDENTIAL = { id: 'k', rawId: 'k', type: 'public-key', response: {} };

  it('answers the challenge of the server with the key of the device', async () => {
    const page = await openBrowser({
      '/auth/passkeys/authenticate/start': START,
      '/auth/passkeys/authenticate/finish': { json: SIGNED_IN },
    });
    passkey.get.mockResolvedValue(CREDENTIAL);

    await act(() => page.auth.current.loginPasskey());

    expect(page.sent('/auth/passkeys/authenticate/finish')).toEqual([
      { ceremonyId: 'c1', credential: CREDENTIAL },
    ]);
    expectSignedIn(page);
  });

  it('signs nobody in when the person closes the prompt', async () => {
    const page = await openBrowser({ '/auth/passkeys/authenticate/start': START });
    passkey.get.mockRejectedValue(new Error('cancelled'));

    await expect(page.auth.current.loginPasskey()).rejects.toThrow('cancelled');

    expectStillSignedOut(page);
  });
});

describe('entering with a sign in made elsewhere', () => {
  it('opens the session it returned', async () => {
    const page = await openBrowser();

    act(() => page.auth.current.enter(SIGNED_IN));

    expectSignedIn(page);
  });
});

describe('creating an account', () => {
  const INVITE = InviteToken.parse('invite');
  const PICTURE = new File(['x'], 'ada.png');
  const register = (page: Browser, picture?: Parameters<AuthValue['register']>[3]) =>
    act(() => page.auth.current.register('ada@kroma.tv', 'ada', 'secret', picture, INVITE));

  it('opens its session with the invitation', async () => {
    const page = await openBrowser({ '/auth/register': { json: SIGNED_IN } });

    await register(page);

    expect(page.sent('/auth/register')).toEqual([
      { email: 'ada@kroma.tv', username: 'ada', password: 'secret', inviteToken: 'invite' },
    ]);
    expect(page.sent('/users/avatar')).toEqual([]);
    expectSignedIn(page);
  });

  it('shows the picture the person chose', async () => {
    const page = await openBrowser({
      '/auth/register': { json: SIGNED_IN },
      '/users/avatar': { json: { avatarUrl: '/avatars/u1' } },
    });

    await register(page, PICTURE);

    expect(page.auth.current.user?.avatarUrl).toBe('/avatars/u1');
    expect(loadSession()?.user.avatarUrl).toBe('/avatars/u1');
  });

  it('wears the avatar the person chose', async () => {
    const worn = { ...SIGNED_IN.user, avatarUrl: '/api/avatars/wave.webp' };
    const page = await openBrowser({
      '/auth/register': { json: SIGNED_IN },
      '/auth/me': { json: { user: worn } },
    });

    await register(page, { id: 'wave', url: '/api/avatars/wave.webp' });

    expect(page.sent('/auth/me')).toContainEqual({ avatar: 'wave' });
    expect(page.sent('/users/avatar')).toEqual([]);
    expect(page.auth.current.user?.avatarUrl).toBe('/api/avatars/wave.webp');
  });

  it('keeps the account when the picture is refused', async () => {
    const page = await openBrowser({
      '/auth/register': { json: SIGNED_IN },
      '/users/avatar': { ok: false, status: 413, json: { error: 'too big' } },
    });

    await register(page, PICTURE);

    expect(page.auth.current.user?.avatarUrl).toBeUndefined();
    expectSignedIn(page);
  });

  it('signs nobody in when the server refuses it', async () => {
    const page = await openBrowser({ '/auth/register': REFUSED });

    await expect(
      page.auth.current.register('ada@kroma.tv', 'ada', 'secret', null),
    ).rejects.toThrow();

    expectStillSignedOut(page);
  });
});

describe('picking a remembered account', () => {
  it('opens its session with the PIN and asks again for what the page shows', async () => {
    const page = await openBrowser();

    const outcome = await act(() => page.auth.current.activate(REMEMBERED, '1234'));

    expect(outcome).toEqual({ ok: true });
    expect(page.sent('/auth/token')).toEqual([{ accessToken: 'access-1', pin: '1234' }]);
    expectSignedIn(page);
  });

  it('says what the server asks for and changes nothing when it refuses', async () => {
    const page = await openBrowser({
      '/auth/token': { ok: false, status: 401, json: { error: 'PIN', pinRequired: true } },
    });

    const outcome = await act(() => page.auth.current.activate(REMEMBERED));

    expect(outcome).toEqual({ ok: false, needsPin: true, error: 'PIN' });
    expectStillSignedOut(page);
  });
});

function signedIn() {
  saveSession(REMEMBERED);
  return openBrowser();
}

describe('leaving an account', () => {
  it('signs out, forgets it and drops everything cached for it', async () => {
    const page = await signedIn();

    await act(() => page.auth.current.logout());

    expect(page.sent('/auth/logout')).toEqual([{ accessToken: 'access-1' }]);
    expect(page.auth.current.user).toBeNull();
    expect(page.client.hasAuth).toBe(false);
    expect(page.cached()).toBeUndefined();
    expect(loadAccounts()).toEqual([]);
  });

  it('goes back to the picker, keeps it there and drops everything cached for it', async () => {
    const page = await signedIn();

    act(() => page.auth.current.switchProfile());

    expect(page.sent('/auth/relock')).toEqual([{ accessToken: 'access-1' }]);
    expect(page.auth.current.user).toBeNull();
    expect(page.client.hasAuth).toBe(false);
    expect(page.cached()).toBeUndefined();
    expect(page.auth.current.accounts).toHaveLength(1);
  });

  it('forgets it from the picker', async () => {
    const page = await signedIn();

    act(() => page.auth.current.forget(user.id));

    expect(page.auth.current.user).toBeNull();
    expect(page.auth.current.accounts).toEqual([]);
  });

  it('keeps it when only its name changed', async () => {
    const page = await signedIn();

    act(() => page.auth.current.updateUser({ username: 'grace' }));

    expect(page.auth.current.user?.username).toBe('grace');
    expect(loadSession()?.user.username).toBe('grace');
  });
});
