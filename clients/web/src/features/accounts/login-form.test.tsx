// @vitest-environment jsdom
import { type PublicUser, type SignInMethod, UserId } from '@kromatv/client/accounts';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from './accounts-stage.fixture';
import { LoginForm } from './login-form.component';

const PASSWORD: SignInMethod = { id: 'password', kind: 'password' };
const PASSKEY: SignInMethod = { id: 'passkey', kind: 'passkey' };
const HOME: SignInMethod = { id: 'p0', kind: 'oidc', label: 'Home' };
const ANA: PublicUser = { id: UserId.parse('ana'), username: 'ana', hasPin: false };

const onSubmit = vi.fn();
const onBack = vi.fn();
const onPasskey = vi.fn();
const onProvider = vi.fn();
const onForgot = vi.fn();

function show(methods: SignInMethod[], over: Partial<ComponentProps<typeof LoginForm>> = {}) {
  return showPage(
    <LoginForm
      profile={null}
      busy={false}
      error={null}
      canGoBack
      canUsePasskey
      methods={{ methods }}
      onBack={onBack}
      onSubmit={onSubmit}
      onPasskey={onPasskey}
      onProvider={onProvider}
      onForgot={onForgot}
      {...over}
    />,
  );
}

function enter() {
  const form = document.querySelector('form');
  if (!form) {
    throw new Error('no form');
  }
  return fireEvent.submit(form);
}

function follows(earlier: string, later: string): boolean {
  const first = screen.getByText(earlier);
  return Boolean(first.compareDocumentPosition(screen.getByText(later)) & 4);
}

const disabled = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the order of the ways in', () => {
  it('leads with the password when the server lists it first', async () => {
    await show([PASSWORD, PASSKEY, HOME]);

    expect(follows('Forgot password?', 'or')).toBe(true);
    expect(follows('or', 'Continue with a passkey')).toBe(true);
    expect(follows('Continue with a passkey', 'Continue with Home')).toBe(true);
  });

  it('leads with the provider when the server lists it first', async () => {
    await show([HOME, PASSWORD]);

    expect(follows('Continue with Home', 'or')).toBe(true);
    expect(follows('or', 'Forgot password?')).toBe(true);
  });

  it('draws no rule with nothing to press beside the password', async () => {
    await show([PASSWORD, PASSKEY], { canUsePasskey: false });

    expect(screen.queryByText('Continue with a passkey')).toBeNull();
    expect(screen.queryByText('or')).toBeNull();
    expect(screen.getByLabelText('Password')).toBeTruthy();
  });

  it('puts the caret in the first field only when the password leads', async () => {
    await show([PASSWORD, HOME]);

    expect(document.activeElement).toBe(screen.getByLabelText('Email or username'));

    cleanup();
    await show([HOME, PASSWORD]);

    expect(document.activeElement).not.toBe(screen.getByLabelText('Email or username'));
  });
});

describe('a server with passwords off', () => {
  it('hides the fields behind a link, and says who may use them', async () => {
    await show([HOME]);
    expect(screen.queryByLabelText('Password')).toBeNull();

    await press('Sign in with a password');

    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(
      screen.getByText('On this server, password sign-in is for administrators only.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in with a password' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Email or username'));
  });

  it('has the password link alone where there is nowhere to go back to', async () => {
    await show([HOME], { canGoBack: false });

    expect(screen.getByRole('button', { name: 'Sign in with a password' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('says nothing of administrators where everyone may type a password', async () => {
    await show([PASSWORD]);

    expect(screen.queryByText(/for administrators only/)).toBeNull();
  });
});

describe('sending the form', () => {
  it('sends the name without its spaces, and the password as typed', async () => {
    await show([PASSWORD]);
    type('Email or username', ' ana ');
    type('Password', ' secret ');

    const left = enter();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('ana', ' secret ');
    expect(left).toBe(false);
  });

  it.each([
    { name: 'no name', who: '  ', password: 'secret' },
    { name: 'no password', who: 'ana', password: '' },
  ])('sends nothing with $name', async ({ who, password }) => {
    await show([PASSWORD]);
    type('Email or username', who);
    type('Password', password);

    enter();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends nothing more while a sign-in is running', async () => {
    await show([PASSWORD], { busy: true });
    type('Email or username', 'ana');
    type('Password', 'secret');

    enter();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps its button off until there is a password', async () => {
    await show([PASSWORD]);
    expect(disabled('Sign in')).toBe(true);

    type('Password', 'secret');

    expect(disabled('Sign in')).toBe(false);
  });

  it('asks a picked profile for its password alone', async () => {
    await show([PASSWORD], { profile: ANA, server: 'Home' });

    expect(screen.getByRole('heading', { name: 'ana' })).toBeTruthy();
    expect(screen.queryByLabelText('Email or username')).toBeNull();
    expect(screen.queryByText('to Home')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Password'));

    type('Password', 'secret');
    enter();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('ana', 'secret');
  });
});

describe('the other presses', () => {
  it('tells a passkey from a provider', async () => {
    await show([PASSKEY, HOME]);

    await press('Continue with a passkey');
    await press('Continue with Home');

    expect(onPasskey).toHaveBeenCalledTimes(1);
    expect(onProvider).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'p0', label: 'Home' }),
    );
  });

  it('leaves a provider that nobody listens to without effect', async () => {
    await show([HOME], { onProvider: undefined });

    await press('Continue with Home');

    expect(onPasskey).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes the name typed so far to the forgotten password', async () => {
    await show([PASSWORD]);
    type('Email or username', ' ana ');

    await press('Forgot password?');

    expect(onForgot).toHaveBeenCalledExactlyOnceWith('ana');
  });

  it('offers no forgotten password and no way back where there is none', async () => {
    await show([PASSWORD], { onForgot: undefined, canGoBack: false });

    expect(screen.queryByText('Forgot password?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('goes back when asked, busy or not', async () => {
    await show([PASSWORD], { busy: true });

    await press('Back');

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('holds every way in while one is running', async () => {
    await show([HOME, PASSWORD], { busy: true });
    type('Password', 'secret');

    expect(disabled('Continue with Home')).toBe(true);
    expect(disabled('Signing in…')).toBe(true);
    expect(disabled('Forgot password?')).toBe(true);
  });

  it('holds the link that opens the password fields as well', async () => {
    await show([HOME], { busy: true });

    expect(disabled('Sign in with a password')).toBe(true);
  });
});

describe('what the form has to say first', () => {
  it('shows why the person is here again, and what went wrong', async () => {
    await show([PASSWORD], { notice: 'Your session expired', error: 'Invalid credentials' });

    expect(follows('Your session expired', 'Invalid credentials')).toBe(true);
  });
});
