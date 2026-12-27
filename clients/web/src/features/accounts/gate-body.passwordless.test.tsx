import { KromaApiError } from '@kromatv/client';
import type { AuthConfig } from '@kromatv/client/accounts';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tabFlowStore } from '#web/shared/lib/accounts/sso-flow';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage, withPasskeys } from './accounts-stage.fixture';
import { GateBody } from './gate-body.component';

const PRIVATE: AuthConfig = { publicUserList: false, hasAccounts: true };
const WITH_PROVIDER: AuthConfig = {
  ...PRIVATE,
  signIn: {
    methods: [
      { id: 'password', kind: 'password' },
      { id: 'p0', kind: 'oidc', label: 'Keycloak' },
    ],
  },
};

const STARTED = { flowId: 'f1', secret: 's', authorizeUrl: '#at-provider', expiresInSec: 60 };

const start = vi.fn();

function gate(config: AuthConfig, auth: Partial<AuthValue> = {}) {
  return showPage(<GateBody config={config} />, { client: { accounts: {}, sso: { start } }, auth });
}

afterEach(() => {
  vi.resetAllMocks();
});

describe('signing in with a passkey', () => {
  beforeEach(() => withPasskeys());

  it('opens the session with one press', async () => {
    const loginPasskey = vi.fn(async () => undefined);
    await gate(PRIVATE, { loginPasskey });

    await press('Continue with a passkey');

    expect(loginPasskey).toHaveBeenCalledTimes(1);
  });

  it.each(['NotAllowedError', 'AbortError'])(
    'says nothing when the prompt is closed with %s',
    async (name) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await gate(PRIVATE, {
        loginPasskey: vi.fn().mockRejectedValue(new DOMException('closed', name)),
      });

      await press('Continue with a passkey');

      expect(screen.queryByText('Passkey sign-in failed')).toBeNull();
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it.each([
    { error: new DOMException('no', 'SecurityError'), said: 'Passkey sign-in failed' },
    { error: new KromaApiError(401, 'failed (401)'), said: 'Invalid credentials' },
  ])('says "$said" when it is refused, and logs why', async ({ error, said }) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await gate(PRIVATE, { loginPasskey: vi.fn().mockRejectedValue(error) });

    await press('Continue with a passkey');

    expect(screen.getByText(said)).toBeTruthy();
    expect(log).toHaveBeenCalledExactlyOnceWith('passkey sign-in failed', error);
  });
});

const pageShown = (how: PageTransitionEventInit) =>
  act(async () => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', how));
  });

describe('signing in through a provider', () => {
  it.each([
    { at: '/login?redirect=%2Fmovies%3Fsort%3Drecent', back: '/movies?sort=recent' },
    { at: '/login?redirect=//evil.test', back: '/' },
    { at: '/login', back: '/' },
    { at: '/shows/s1?season=2', back: '/shows/s1?season=2' },
  ])('leaves $at for the provider, to come back to $back', async ({ at, back }) => {
    start.mockResolvedValue(STARTED);
    window.history.replaceState(null, '', at);
    await gate(WITH_PROVIDER);

    await press('Continue with Keycloak');

    expect(start).toHaveBeenCalledWith('p0', { invite: undefined, from: undefined });
    expect(window.location.hash).toBe('#at-provider');
    expect(tabFlowStore.load('f1')).toMatchObject({ purpose: 'signIn', returnTo: back });
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy();
  });

  it('is ready again when the person comes back with the back button', async () => {
    start.mockResolvedValue(STARTED);
    await gate(WITH_PROVIDER);
    await press('Continue with Keycloak');

    await pageShown({ persisted: false });
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy();
    await pageShown({ persisted: true });

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it.each([
    { error: new Error('offline'), said: 'Could not start the sign-in with Keycloak' },
    {
      error: new KromaApiError(429, 'failed (429)', { error: 'Too many sign-ins in progress' }),
      said: 'Too many sign-ins in progress',
    },
  ])('says "$said" when the sign-in cannot start', async ({ error, said }) => {
    start.mockRejectedValue(error);
    await gate(WITH_PROVIDER);

    await press('Continue with Keycloak');

    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
});
