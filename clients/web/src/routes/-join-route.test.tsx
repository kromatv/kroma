import { AVATARS, layAvatarsOut } from '@kromatv/app/test';
import { KromaApiError } from '@kromatv/client';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tabFlowStore } from '#web/shared/lib/accounts/sso-flow';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { pendingAnswer, press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route } from './join';

const checkInvite = vi.fn();
const config = vi.fn();
const avatars = vi.fn();
const start = vi.fn();
const register = vi.fn<AuthValue['register']>();

const CONFIG = { publicUserList: true, hasAccounts: true };
const KEYCLOAK = { id: 'p0', kind: 'oidc', label: 'Keycloak' };
const GOOGLE = { id: 'p1', kind: 'oidc', label: 'Google' };
const PASSWORD = { id: 'password', kind: 'password' };
const STARTED = { flowId: 'f1', secret: 's', authorizeUrl: '#at-provider', expiresInSec: 60 };

function join(at = '/join?invite=i1') {
  return visitRoute(Route, {
    path: '/join',
    at,
    client: { accounts: { checkInvite }, sso: { start } },
    auth: { register },
  });
}

function fill(password = 'a secret') {
  type('Email', ' ana@kroma.test ');
  type('Username', ' ana ');
  type('Password', password);
}

function pickPhoto(photo?: File) {
  const input = document.querySelector('input[type="file"]');
  return act(async () => {
    fireEvent.change(input ?? document.body, { target: { files: photo ? [photo] : [] } });
  });
}

const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/143 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143 Safari/537.36';

const refusal = (error: string) => new KromaApiError(409, 'failed (409)', { error });

const PHOTO = new File(['me'], 'me.png', { type: 'image/png' });

beforeEach(() => {
  checkInvite.mockResolvedValue({ valid: true });
  config.mockResolvedValue({});
  register.mockResolvedValue(undefined);
  avatars.mockResolvedValue({ rows: [] });
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(url.endsWith('/avatars') ? await avatars() : { ...CONFIG, ...(await config()) }),
  );
});

afterEach(() => {
  vi.resetAllMocks();
});

const canPress = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') !== 'true';

describe('the join route', () => {
  it('keeps the button shut until the three fields hold something usable', async () => {
    await join();
    const shut = canPress('Create my account');

    fill();

    expect([shut, canPress('Create my account')]).toEqual([false, true]);
  });

  it('keeps it shut on a password shorter than the server takes', async () => {
    await join();

    fill('seven c');

    expect(canPress('Create my account')).toBe(false);
  });

  it('is busy while the server creates the account', async () => {
    register.mockReturnValue(pendingAnswer<void>().promise);
    await join();
    fill();

    await press('Create my account');

    expect(screen.getByRole('button', { name: 'Creating…' })).toBeTruthy();
  });

  it('opens the form on an invitation that still holds', async () => {
    await join();

    expect(checkInvite).toHaveBeenCalledExactlyOnceWith('i1');
    expect(screen.getByRole('heading', { name: 'Join KROMA' })).toBeTruthy();
  });

  it('shows neither while the invitation is checked', async () => {
    checkInvite.mockReturnValue(pendingAnswer().promise);

    await join();

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it.each(['/join', '/join?invite='])('refuses %s without asking the server', async (at) => {
    await join(at);

    expect(screen.getByRole('heading', { name: 'Invalid invitation' })).toBeTruthy();
    expect(checkInvite).not.toHaveBeenCalled();
  });

  it('says an invitation the server refuses is invalid', async () => {
    checkInvite.mockResolvedValue({ valid: false });

    await join();

    expect(screen.getByRole('heading', { name: 'Invalid invitation' })).toBeTruthy();
  });

  it('says the same of one that cannot be checked', async () => {
    checkInvite.mockRejectedValue(new Error('offline'));

    await join();

    expect(screen.getByRole('heading', { name: 'Invalid invitation' })).toBeTruthy();
  });

  it('creates the account with what was typed, trimmed, then opens the home', async () => {
    const router = await join();
    fill();

    await press('Create my account');

    expect(register).toHaveBeenCalledExactlyOnceWith(
      'ana@kroma.test',
      'ana',
      'a secret',
      null,
      'i1',
    );
    expect(router.state.location.pathname).toBe('/');
  });

  it('creates nothing when a form with a field missing is sent', async () => {
    await join();
    type('Email', 'ana@kroma.test');

    await act(async () => {
      fireEvent.submit(screen.getByLabelText('Email'));
    });

    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    [
      'in its own words',
      refusal('This username is already taken'),
      'This username is already taken',
    ],
    ['when it gave no reason', new Error('offline'), "Couldn't create the account"],
  ])('says why the server refused, %s', async (_how, reason, said) => {
    register.mockRejectedValue(reason);
    const router = await join();
    fill();

    await press('Create my account');

    expect(screen.getByText(said)).toBeTruthy();
    expect(router.state.location.pathname).toBe('/join');
  });
});

describe('the way from the web to the app', () => {
  it('opens the same invitation in the app from a phone', async () => {
    const assign = vi.fn();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID);
    vi.stubGlobal('location', { origin: 'http://localhost', assign });
    await join();

    await press('Open in the KROMA app');

    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'kroma://join?server=http%3A%2F%2Flocalhost&invite=i1',
    );
  });

  it('is not offered on a computer', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC);

    await join();

    expect(screen.queryByRole('button', { name: 'Open in the KROMA app' })).toBeNull();
  });
});

describe('joining a server with other ways in', () => {
  it('offers them under the form where passwords are on', async () => {
    config.mockResolvedValue({ signIn: { methods: [PASSWORD, KEYCLOAK] } });

    await join();

    expect(screen.getByText('Or join with an account you already have')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create my account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Keycloak' })).toBeTruthy();
  });

  it('shows no form where passwords are off', async () => {
    config.mockResolvedValue({ signIn: { methods: [KEYCLOAK, GOOGLE] } });

    await join();

    expect(screen.getByText('Choose how you sign in to create your account.')).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create my account' })).toBeNull();
    expect(screen.queryByText('Or join with an account you already have')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
  });

  it('asks for a password while the server has not said, or cannot', async () => {
    config.mockRejectedValue(new Error('offline'));

    await join();

    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.queryByText('Or join with an account you already have')).toBeNull();
  });

  it('leaves for the provider with the invitation in hand', async () => {
    config.mockResolvedValue({ signIn: { methods: [KEYCLOAK] } });
    start.mockResolvedValue(STARTED);
    await join();

    await press('Continue with Keycloak');

    expect(start).toHaveBeenCalledWith('p0', { invite: 'i1', from: undefined });
    expect(window.location.hash).toBe('#at-provider');
    expect(tabFlowStore.load('f1')).toMatchObject({ purpose: 'signIn', returnTo: '/' });
    expect(canPress('Continue with Keycloak')).toBe(false);
  });

  it('says a provider could not be opened', async () => {
    config.mockResolvedValue({ signIn: { methods: [KEYCLOAK] } });
    start.mockRejectedValue(new Error('offline'));
    await join();

    await press('Continue with Keycloak');

    expect(screen.getByText('Could not start the sign-in with Keycloak')).toBeTruthy();
    expect(canPress('Continue with Keycloak')).toBe(true);
  });
});

describe('the picture of a new account', () => {
  const letGo = vi.fn();

  beforeEach(() => {
    let made = 0;
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn(() => `blob:photo-${(made += 1)}`),
        revokeObjectURL: letGo,
      }),
    );
  });

  it('opens the file chooser from the avatars of the tile', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    await join();
    await press('Choose an avatar');

    await press('Use my own photo');

    expect(click).toHaveBeenCalledTimes(1);
  });

  it('starts with an avatar of the first row, which goes along with the account', async () => {
    avatars.mockResolvedValue(AVATARS);
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    await join();
    type('Username', 'ana');
    const initials = screen.queryByText('AN');
    fill();

    await press('Create my account');

    expect(initials).toBeNull();
    expect(register.mock.lastCall?.[3]).toMatchObject({ id: 'wink' });
  });

  it('is the avatar picked in place of it', async () => {
    avatars.mockResolvedValue(AVATARS);
    await join();
    fill();
    await press('Choose an avatar');
    await layAvatarsOut();

    await press('Party, 1', 'radio');
    await press('Save');
    await press('Create my account');

    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(register.mock.lastCall?.[3]).toMatchObject({ id: 'disco' });
  });

  it('shows the initials of the name typed until a photo is picked', async () => {
    await join();

    type('Username', 'ana lee');

    expect(screen.getByText('AL')).toBeTruthy();

    await pickPhoto(PHOTO);

    expect(screen.queryByText('AL')).toBeNull();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('blob:photo-1');
  });

  it('goes along with the account', async () => {
    await join();
    fill();
    await pickPhoto(PHOTO);

    await press('Create my account');

    expect(register.mock.lastCall?.[3]).toBe(PHOTO);
  });

  it('stays when the chooser comes back empty', async () => {
    await join();
    fill();
    await pickPhoto(PHOTO);
    await pickPhoto();

    await press('Create my account');

    expect(register.mock.lastCall?.[3]).toBe(PHOTO);
  });

  it('lets go of the photo it replaces, and of the last one on the way out', async () => {
    await join();
    await pickPhoto(PHOTO);

    await pickPhoto(PHOTO);

    expect(letGo).toHaveBeenLastCalledWith('blob:photo-1');

    cleanup();

    expect(letGo).toHaveBeenLastCalledWith('blob:photo-2');
  });
});
