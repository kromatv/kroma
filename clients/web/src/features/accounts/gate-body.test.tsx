// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import { type AuthConfig, type PublicUser, UserId } from '@kromatv/client/accounts';
import { dropKidsProfileAsk, kidsProfileAsked } from '@kromatv/core';
import type { ActivateResult } from '@kromatv/ui';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, useMemo, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthValue, useAuth } from '#web/shared/lib/providers/auth-context';
import { pendingAnswer, press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { remembered, showPage } from './accounts-stage.fixture';
import { GateBody } from './gate-body.component';

const LISTED: AuthConfig = { publicUserList: true, hasAccounts: true, serverName: 'Home' };
const PRIVATE: AuthConfig = { ...LISTED, publicUserList: false };

const BEN: PublicUser = { id: UserId.parse('ben'), username: 'ben', hasPin: false };

const users = vi.fn();
const requestReset = vi.fn();
const kidsList = vi.fn();
const kidsOpen = vi.fn();

function gate(config: AuthConfig, auth: Partial<AuthValue> = {}, body?: ReactNode) {
  return showPage(body ?? <GateBody config={config} />, {
    client: { accounts: { users, requestReset, kids: { list: kidsList, open: kidsOpen } } },
    auth,
  });
}

function ForgettingGate({ config }: Readonly<{ config: AuthConfig }>) {
  const auth = useAuth();
  const [accounts, setAccounts] = useState(auth.accounts);
  const value = useMemo(
    () => ({
      ...auth,
      accounts,
      forget: (id: UserId) => setAccounts((kept) => kept.filter((one) => one.user.id !== id)),
    }),
    [auth, accounts],
  );
  return (
    <AuthContext value={value}>
      <GateBody config={config} />
    </AuthContext>
  );
}

function signIn() {
  type('Email or username', 'ana');
  type('Password', 'secret');
  return press('Sign in');
}

function refusing(error: unknown): Partial<AuthValue> {
  return { login: vi.fn().mockRejectedValue(error) };
}

const ENTERED: ActivateResult = { ok: true };
const PIN_ASKED: ActivateResult = { ok: false, needsPin: true };
const TURNED_AWAY: ActivateResult = { ok: false, needsPin: false };
const UNANSWERED: ActivateResult = { ok: false, needsPin: false, unreachable: true };
const UNEXPECTED = 'The server hit an unexpected error. Try again in a moment.';

const locked: Partial<AuthValue> = {
  accounts: [remembered('ana')],
  activate: async () => PIN_ASKED,
};

async function enterPin(code: string) {
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Current PIN'), { target: { value: code } });
  });
}

beforeEach(() => {
  users.mockResolvedValue([BEN]);
  kidsList.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  dropKidsProfileAsk();
});

describe('what the gate opens on', () => {
  it('lists the accounts of a server that shows them, and offers another one', async () => {
    await gate(LISTED);

    expect(screen.getByText("Who's watching?")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ben' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a profile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a Kids profile' })).toBeNull();
  });

  it('still offers to add a profile when the accounts cannot be read', async () => {
    users.mockRejectedValue(new Error('offline'));

    await gate(LISTED);

    expect(screen.queryByRole('button', { name: 'ben' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add a profile' })).toBeTruthy();
  });

  it('asks who it is on a server that keeps its accounts to itself', async () => {
    await gate(PRIVATE);

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('to Home')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(users).not.toHaveBeenCalled();
  });

  it.each([{ serverName: undefined }, { serverName: 'KROMA' }])(
    'names no server when it is called $serverName',
    async ({ serverName }) => {
      await gate({ ...PRIVATE, serverName });

      expect(screen.queryByText(/^to /)).toBeNull();
    },
  );

  it('offers the profiles remembered here on such a server, then asks who it is once they are gone', async () => {
    await gate(PRIVATE, { accounts: [remembered('ana')] }, <ForgettingGate config={PRIVATE} />);
    expect(screen.getByRole('button', { name: 'ana' })).toBeTruthy();

    await press('Sign out');

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
  });

  it('stays on the picker when a profile is forgotten on a server that lists its accounts', async () => {
    await gate(LISTED, { accounts: [remembered('ana')] }, <ForgettingGate config={LISTED} />);

    await press('Sign out');

    expect(screen.queryByRole('button', { name: 'ana' })).toBeNull();
    expect(screen.getByRole('button', { name: 'ben' })).toBeTruthy();
  });
});

describe('signing in with a password', () => {
  it('sends what was typed, and is busy until the server answers', async () => {
    const answer = pendingAnswer<undefined>();
    const login = vi.fn(() => answer.promise);
    await gate(PRIVATE, { login });

    await signIn();

    expect(login).toHaveBeenCalledExactlyOnceWith('ana', 'secret');
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy();

    await act(async () => answer.answer(undefined));

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it.each([
    {
      name: 'a refused password',
      error: new KromaApiError(401, 'POST /auth/login failed (401)'),
      said: 'Invalid credentials',
    },
    {
      name: 'an error that says invalid',
      error: new Error('Invalid login'),
      said: 'Invalid credentials',
    },
    {
      name: 'an error in French',
      error: new Error('Identifiants incorrects'),
      said: 'Invalid credentials',
    },
    {
      name: 'a lockout the server puts in words',
      error: new KromaApiError(429, 'failed (429)', { error: 'Wait 30 seconds' }),
      said: 'Wait 30 seconds',
    },
    {
      name: 'a lockout with no words',
      error: new KromaApiError(429, 'failed (429)'),
      said: 'Too many login attempts, try again later',
    },
    {
      name: 'a server that answers something else',
      error: new KromaApiError(500, 'failed (500)', { error: 'boom' }),
      said: 'Sign-in failed',
    },
    { name: 'something that is no error', error: '401', said: 'Sign-in failed' },
  ])('says "$said" for $name', async ({ error, said }) => {
    await gate(PRIVATE, refusing(error));

    await signIn();

    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('forgets a refusal when the person goes back to the profiles', async () => {
    await gate(LISTED, refusing(new Error('401')));
    await press('Add a profile');
    await signIn();
    expect(screen.getByText('Invalid credentials')).toBeTruthy();

    await press('Back');

    expect(screen.getByText("Who's watching?")).toBeTruthy();
    expect(screen.queryByText('Invalid credentials')).toBeNull();
  });

  it('says on the profiles that a sign-in left running has failed', async () => {
    const answer = pendingAnswer<undefined>();
    await gate(LISTED, { login: () => answer.promise });
    await press('Add a profile');
    await signIn();
    await press('Back');

    await act(async () => answer.refuse(new Error('401')));

    expect(screen.getByText("Who's watching?")).toBeTruthy();
    expect(screen.getByText('Invalid credentials')).toBeTruthy();
  });
});

describe('a forgotten password', () => {
  it('asks for the reset of the account that was being typed', async () => {
    requestReset.mockResolvedValue(undefined);
    await gate(PRIVATE);
    type('Email or username', ' ana ');

    await press('Forgot password?');
    await press('Notify the owner');

    expect(requestReset).toHaveBeenCalledExactlyOnceWith('ana');
    expect(screen.getByText('Request sent')).toBeTruthy();
  });

  it('answers the same when the request is refused, so it never says whether an account exists', async () => {
    requestReset.mockRejectedValue(new KromaApiError(404, 'failed (404)'));
    await gate(PRIVATE);
    await press('Forgot password?');
    type('Email or username', 'nobody');

    await press('Notify the owner');

    expect(screen.getByText('Request sent')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Notify the owner' })).toBeNull();
  });

  it('drops the refusal that led there, and starts over the next time', async () => {
    requestReset.mockResolvedValue(undefined);
    await gate(PRIVATE, refusing(new Error('401')));
    await signIn();
    await press('Forgot password?');
    await press('Notify the owner');

    await press('Back');

    expect(screen.queryByText('Invalid credentials')).toBeNull();
    expect(screen.getByLabelText('Email or username')).toHaveProperty('value', '');

    await press('Forgot password?');

    expect(screen.getByRole('button', { name: 'Notify the owner' })).toBeTruthy();
  });
});

describe('a Kids profile picked', () => {
  const enter = vi.fn();

  beforeEach(async () => {
    kidsList.mockResolvedValue([{ id: UserId.parse('leo'), username: 'leo' }]);
    await gate(LISTED, { accounts: [remembered('ana')], enter });
  });

  it('says why the server would not open it, and forgets it on the next try', async () => {
    const opened = { token: 't', accessToken: 'leo-access' };
    kidsOpen.mockRejectedValueOnce(new KromaApiError(403, 'failed (403)', { error: 'Too late' }));
    kidsOpen.mockResolvedValueOnce(opened);

    await press('leo');

    expect(screen.getByText('Too late')).toBeTruthy();
    expect(enter).not.toHaveBeenCalled();

    await press('leo');

    expect(screen.queryByText('Too late')).toBeNull();
    expect(enter).toHaveBeenCalledExactlyOnceWith(opened);
  });

  it('forgets the refusal once the person goes elsewhere', async () => {
    kidsOpen.mockRejectedValue(new Error('offline'));
    await press('leo');
    expect(screen.getByText(UNEXPECTED)).toBeTruthy();

    await press('Add a profile');
    await press('Back');

    expect(screen.getByText("Who's watching?")).toBeTruthy();
    expect(screen.queryByText(UNEXPECTED)).toBeNull();
  });

  it('says nothing of a refusal that comes after they went elsewhere', async () => {
    const answer = pendingAnswer<undefined>();
    kidsOpen.mockReturnValue(answer.promise);
    await press('leo');
    await press('Add a profile');

    await act(async () => answer.refuse(new Error('offline')));
    expect(screen.queryByText(UNEXPECTED)).toBeNull();

    await press('Back');
    expect(screen.queryByText(UNEXPECTED)).toBeNull();
  });
});

describe('a profile picked', () => {
  it('asks for the password of one this device does not remember', async () => {
    const login = vi.fn(async () => undefined);
    await gate(LISTED, { login });

    await press('ben');

    expect(screen.getByRole('heading', { name: 'ben' })).toBeTruthy();
    expect(screen.queryByLabelText('Email or username')).toBeNull();

    type('Password', 'secret');
    await press('Sign in');

    expect(login).toHaveBeenCalledExactlyOnceWith('ben', 'secret');
  });

  it('says the session expired when a remembered one is no longer let in', async () => {
    await gate(LISTED, { accounts: [remembered('ana')], activate: async () => TURNED_AWAY });

    await press('ana');

    expect(screen.getByText(/^Your session expired/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ana' })).toBeTruthy();
  });

  it('enters one locked behind a PIN with that PIN', async () => {
    const ana = remembered('ana');
    const activate = vi.fn<AuthValue['activate']>();
    activate.mockResolvedValueOnce(PIN_ASKED).mockResolvedValueOnce(ENTERED);
    await gate(LISTED, { accounts: [ana], activate });
    await press('ana');

    await enterPin('1234');

    expect(activate).toHaveBeenLastCalledWith(ana, '1234');
  });

  it('sends a PIN on an access that is gone to the password, and says why', async () => {
    const activate = vi.fn<AuthValue['activate']>();
    activate.mockResolvedValueOnce(PIN_ASKED).mockResolvedValueOnce(TURNED_AWAY);
    await gate(LISTED, { accounts: [remembered('ana')], activate });
    await press('ana');

    await enterPin('1234');

    expect(screen.getByText(/^Your session expired/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ana' })).toBeTruthy();
  });

  it('goes back from the PIN to the profiles', async () => {
    await gate(LISTED, locked);
    await press('ana');

    await press('Back');

    expect(screen.getByText("Who's watching?")).toBeTruthy();
  });

  it('enters an admin to add a Kids profile, and forgets it when they walk away', async () => {
    await gate(LISTED, { ...locked, accounts: [remembered('max', ['users.manage'])] });

    await press('Add a Kids profile');

    expect(kidsProfileAsked('max')).toBe(true);

    await press('Back');

    expect(kidsProfileAsked('max')).toBe(false);
  });

  it('stays on the profiles when the server does not answer, and enters on the next try', async () => {
    const activate = vi.fn<AuthValue['activate']>();
    activate.mockResolvedValueOnce(UNANSWERED).mockResolvedValueOnce(ENTERED);
    await gate(LISTED, { accounts: [remembered('ana')], activate });

    await press('ana');

    expect(screen.getByText("Who's watching?")).toBeTruthy();
    expect(screen.getByText(UNEXPECTED)).toBeTruthy();

    await press('ana');

    expect(activate).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(UNEXPECTED)).toBeNull();
  });

  it('says so too on the way to a Kids profile, and no longer asks for its form', async () => {
    const max = remembered('max', ['users.manage']);
    await gate(LISTED, { accounts: [max], activate: async () => UNANSWERED });

    await press('Add a Kids profile');

    expect(screen.getByText(UNEXPECTED)).toBeTruthy();
    expect(kidsProfileAsked('max')).toBe(false);
  });
});
