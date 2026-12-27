import { KromaApiError } from '@kromatv/client';
import type { AuthConfig } from '@kromatv/client/accounts';
import { FlowId, type FlowResult, ProviderId } from '@kromatv/client/sso';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { type FlowPurpose, tabFlowStore, takeOutcome } from '#web/shared/lib/accounts/sso-flow';
import { pendingAnswer, press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { remembered, showPage, withPasskeys } from './accounts-stage.fixture';
import { SsoReturn } from './sso-return.component';

const FLOW = FlowId.parse('f1');
const KEYS = { flowId: FLOW, secret: 'tab-secret', code: 'c0de' };

const CONFIG: AuthConfig = {
  publicUserList: true,
  hasAccounts: true,
  serverName: 'Home',
  signIn: {
    methods: [
      { id: 'p0', kind: 'oidc', label: 'Keycloak' },
      { id: 'password', kind: 'password' },
      { id: 'passkey', kind: 'passkey' },
    ],
  },
};

const SESSION: FlowResult = {
  status: 'signedIn',
  token: 't',
  accessToken: 'ana-access',
  user: remembered('ana').user,
};

const finish = vi.fn();
const claim = vi.fn();
const config = vi.fn();

function begin({ purpose = 'signIn', returnTo = '/movies' }: Partial<Begun> = {}) {
  tabFlowStore.save({
    flowId: FLOW,
    secret: 'tab-secret',
    purpose,
    provider: ProviderId.parse('p0'),
    returnTo,
  });
}

interface Begun {
  purpose: FlowPurpose;
  returnTo: string;
}

function comeBack(auth: Partial<AuthValue> = {}) {
  return showPage(<SsoReturn flow="f1" code="c0de" />, {
    client: { accounts: { config }, sso: { finish, claim } },
    auth,
  });
}

async function comeBackWaiting(auth: Partial<AuthValue> = {}) {
  finish.mockResolvedValue({ status: 'emailTaken' });
  begin();
  const router = await comeBack(auth);
  await press('I already have an account');
  return router;
}

function signInByPassword() {
  type('Email or username', ' ana ');
  type('Password', 'secret');
  return press('Sign in');
}

beforeEach(() => {
  config.mockResolvedValue(CONFIG);
  claim.mockResolvedValue(undefined);
});

afterEach(() => {
  configure({ reactStrictMode: false });
  vi.resetAllMocks();
});

describe('coming back from a provider', () => {
  it('waits while the server finishes the sign-in', async () => {
    const answer = pendingAnswer<FlowResult>();
    finish.mockReturnValue(answer.promise);
    begin();

    await comeBack();

    expect(screen.getByText('Finishing sign-in…')).toBeTruthy();
    expect(finish).toHaveBeenCalledExactlyOnceWith(KEYS);
  });

  it('collects the sign-in once, though the page starts twice', async () => {
    configure({ reactStrictMode: true });
    finish.mockReturnValue(pendingAnswer<FlowResult>().promise);
    begin();

    await comeBack();

    expect(finish).toHaveBeenCalledExactlyOnceWith(KEYS);
    expect(config).toHaveBeenCalledTimes(1);
  });

  it('opens the session and puts the person back where they were', async () => {
    const enter = vi.fn();
    finish.mockResolvedValue(SESSION);
    begin({ returnTo: '/movies?sort=recent' });

    const router = await comeBack({ enter });

    expect(enter).toHaveBeenCalledExactlyOnceWith(SESSION);
    expect(router.state.location.href).toBe('/movies?sort=recent');
    expect(router.history).toHaveLength(1);
  });

  it.each([
    ['/movies?sort=recent', { redirect: '/movies?sort=recent' }],
    ['//evil.test/', {}],
  ])('welcomes a person who comes in for the first time, from %s', async (returnTo, search) => {
    const enter = vi.fn();
    finish.mockResolvedValue({ ...SESSION, isNew: true });
    begin({ returnTo });

    const router = await comeBack({ enter });

    expect(enter).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/welcome');
    expect(router.state.location.search).toEqual(search);
  });

  it.each(['https://evil.test/', '//evil.test/', '/login'])(
    'goes home rather than to %s',
    async (returnTo) => {
      finish.mockResolvedValue(SESSION);
      begin({ returnTo });

      const router = await comeBack();

      expect(router.state.location.href).toBe('/');
    },
  );

  it('hands a linked account to the page that asked, without opening a session', async () => {
    const enter = vi.fn();
    finish.mockResolvedValue({ status: 'linked' });
    begin({ purpose: 'link', returnTo: '/account?section=security' });

    const router = await comeBack({ enter });

    expect(router.state.location.href).toBe('/account?section=security');
    expect(takeOutcome('link')).toEqual({
      purpose: 'link',
      provider: 'p0',
      result: { status: 'linked' },
    });
    expect(enter).not.toHaveBeenCalled();
  });

  it('hands a refused test to the admin page, which says why itself', async () => {
    const refused = { status: 'refused', reason: 'group' };
    finish.mockResolvedValue(refused);
    begin({ purpose: 'test', returnTo: '//evil.test' });

    const router = await comeBack();

    expect(router.state.location.href).toBe('/');
    expect(takeOutcome('test')).toMatchObject({ purpose: 'test', result: refused });
  });
});

describe('coming back with nobody signed in', () => {
  it.each([
    { name: 'no code', ui: <SsoReturn flow="f1" /> },
    { name: 'a flow another tab began', ui: <SsoReturn flow="f2" code="c0de" /> },
  ])('says the sign-in was started somewhere else for $name', async ({ ui }) => {
    begin();

    await showPage(ui, { client: { accounts: { config }, sso: { finish } } });

    expect(screen.getByText('This sign-in was started somewhere else')).toBeTruthy();
    expect(finish).not.toHaveBeenCalled();
    expect(config).not.toHaveBeenCalled();
  });

  it('says the sign-in expired when the server knows of no flow to come back with', async () => {
    await showPage(<SsoReturn />, { client: { accounts: { config }, sso: { finish } } });

    expect(screen.getByText('This sign-in has expired')).toBeTruthy();
    expect(finish).not.toHaveBeenCalled();
  });

  it('says the same when the flow is gone by the time it is collected', async () => {
    begin();
    const pending = tabFlowStore.load(FLOW);
    vi.spyOn(tabFlowStore, 'load').mockReturnValueOnce(pending).mockReturnValueOnce(null);

    await comeBack();

    expect(screen.getByText('This sign-in was started somewhere else')).toBeTruthy();
  });

  it('says the sign-in expired when the server refuses its keys, and offers to start again', async () => {
    finish.mockRejectedValue(new KromaApiError(404, 'POST /auth/sso/finish failed (404)'));
    begin();

    const router = await comeBack();

    expect(screen.getByText('This sign-in has expired')).toBeTruthy();
    expect(screen.getByText('Start again from the sign-in screen.')).toBeTruthy();
    expect(tabFlowStore.load(FLOW)).toBeNull();

    await press('Back to sign-in', 'link');

    await waitFor(() => expect(router.state.location.href).toBe('/login'));
  });

  it('names the provider and the server in a refusal', async () => {
    finish.mockResolvedValue({ status: 'refused', reason: 'group' });
    begin();

    await comeBack();

    expect(screen.getByRole('heading', { name: 'You are not on the list' })).toBeTruthy();
    expect(
      screen.getByText('Your account at Keycloak is not in a group that Home lets in.'),
    ).toBeTruthy();
    expect(screen.queryByText('I already have an account')).toBeNull();
    expect(screen.queryByText(/Reference/)).toBeNull();
  });

  it('names them in general words when the server configuration cannot be read', async () => {
    config.mockRejectedValue(new Error('offline'));
    finish.mockResolvedValue({ status: 'refused', reason: 'linkedElsewhere' });
    begin();

    await comeBack();

    expect(
      screen.getByText(
        'This sign-in with your provider already belongs to another account on KROMA.',
      ),
    ).toBeTruthy();
  });

  it('gives a failure its reference for an administrator', async () => {
    finish.mockResolvedValue({ status: 'failed', reason: 'token.audience' });
    begin();

    await comeBack();

    expect(screen.getByText('The sign-in did not go through')).toBeTruthy();
    expect(screen.getByText('Reference for an administrator: token.audience')).toBeTruthy();
  });

  it('says a sign-in cancelled at the provider was cancelled', async () => {
    finish.mockResolvedValue({ status: 'failed', reason: 'provider.access_denied' });
    begin();

    await comeBack();

    expect(screen.getByText('You cancelled the sign-in at Keycloak.')).toBeTruthy();
  });

  it('says a sign-in the server has not finished has expired', async () => {
    finish.mockResolvedValue({ status: 'pending' });
    begin();

    await comeBack();

    expect(screen.getByText('This sign-in has expired')).toBeTruthy();
  });
});

describe('an identity that waits for an account', () => {
  it.each([
    { status: 'requested', title: 'Your request has been sent' },
    { status: 'emailTaken', title: 'You already have an account here' },
    { status: 'invitationOnly', title: 'This server is invitation only' },
  ])('says so when it is $status, and offers an account to link it to', async (waiting) => {
    finish.mockResolvedValue({ status: waiting.status });
    begin();

    await comeBack();

    expect(screen.getByRole('heading', { name: waiting.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I already have an account' })).toBeTruthy();
    expect(screen.getByText('Back to sign-in')).toBeTruthy();
  });

  it('asks for the password of the account, and never for another provider', async () => {
    await comeBackWaiting();

    expect(
      screen.getByText('Sign in to your KROMA account once, and Keycloak will be linked to it.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.queryByText('Continue with Keycloak')).toBeNull();
    expect(screen.queryByText('Continue with a passkey')).toBeNull();
    expect(screen.queryByText('Forgot password?')).toBeNull();
  });

  it('links the identity once the person has signed in, then opens KROMA', async () => {
    const login = vi.fn(async () => undefined);
    const router = await comeBackWaiting({ login });

    await signInByPassword();

    expect(login).toHaveBeenCalledExactlyOnceWith('ana', 'secret');
    expect(claim).toHaveBeenCalledExactlyOnceWith(KEYS);
    expect(router.state.location.href).toBe('/');
    expect(router.history).toHaveLength(1);
    expect(tabFlowStore.load(FLOW)).toBeNull();
  });

  it('links it after a passkey just the same', async () => {
    withPasskeys();
    const loginPasskey = vi.fn(async () => undefined);
    const router = await comeBackWaiting({ loginPasskey });

    await press('Continue with a passkey');

    expect(loginPasskey).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledExactlyOnceWith(KEYS);
    expect(router.state.location.href).toBe('/');
  });

  it('shows what the server said of a refused sign-in, and keeps the form and the flow', async () => {
    const locked = new KromaApiError(429, 'failed (429)', { error: 'Wait 30 seconds' });
    const router = await comeBackWaiting({ login: vi.fn().mockRejectedValue(locked) });

    await signInByPassword();

    expect(screen.getByText('Wait 30 seconds')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(claim).not.toHaveBeenCalled();
    expect(tabFlowStore.load(FLOW)).not.toBeNull();
    expect(router.state.location.href).toBe('/start');
  });

  it('forgets the refusal when the person goes back', async () => {
    await comeBackWaiting({ login: vi.fn().mockRejectedValue(new Error('offline')) });
    await signInByPassword();
    expect(screen.getByText('Sign-in failed')).toBeTruthy();

    await press('Back');

    expect(screen.getByText('You already have an account here')).toBeTruthy();

    await press('I already have an account');

    expect(screen.queryByText('Sign-in failed')).toBeNull();
  });

  it('is busy until the identity is linked', async () => {
    const answer = pendingAnswer<undefined>();
    claim.mockReturnValue(answer.promise);
    await comeBackWaiting();

    await signInByPassword();

    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy();
  });

  it('says the link failed but the person is in, and drops the flow', async () => {
    claim.mockRejectedValue(new Error('offline'));
    const router = await comeBackWaiting();

    await signInByPassword();

    expect(screen.getByRole('heading', { name: 'Keycloak could not be linked' })).toBeTruthy();
    expect(
      screen.getByText('You are signed in. Link Keycloak again from your account settings.'),
    ).toBeTruthy();
    expect(tabFlowStore.load(FLOW)).toBeNull();

    fireEvent.click(screen.getByText('Continue to KROMA'));

    await waitFor(() => expect(router.state.location.href).toBe('/'));
  });

  it("gives the server's own words when it says why the link failed", async () => {
    claim.mockRejectedValue(
      new KromaApiError(409, 'failed (409)', { error: 'This sign-in already belongs to Bob' }),
    );
    await comeBackWaiting();

    await signInByPassword();

    expect(screen.getByText('This sign-in already belongs to Bob')).toBeTruthy();
  });
});
