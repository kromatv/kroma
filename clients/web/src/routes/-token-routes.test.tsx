import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { pendingAnswer, person, press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route as ResetRoute } from './reset';
import { Route as VerifyEmailRoute } from './verify-email';

const checkReset = vi.fn();
const redeemReset = vi.fn();
const checkEmailVerification = vi.fn();
const confirmEmailVerification = vi.fn();
const config = vi.fn();

const CONFIG = { publicUserList: true, hasAccounts: true };

const canPress = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') !== 'true';

afterEach(() => {
  vi.resetAllMocks();
});

const wayOut = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

const reset = (at = '/reset?token=t1', auth?: Partial<AuthValue>) =>
  visitRoute(ResetRoute, {
    path: '/reset',
    at,
    client: { accounts: { checkReset, redeemReset } },
    auth,
  });

describe('the reset route', () => {
  beforeEach(() => {
    checkReset.mockResolvedValue({ valid: true, username: 'ana' });
    redeemReset.mockResolvedValue(undefined);
  });

  it('asks for the code and a new password on a link that still holds', async () => {
    await reset();

    expect(checkReset).toHaveBeenCalledExactlyOnceWith('t1');
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeTruthy();
    expect(screen.getByText('ana')).toBeTruthy();
    expect(canPress('Set my new password')).toBe(false);
  });

  it('says a link with no token is invalid, and leads to the sign-in page', async () => {
    await reset('/reset');

    expect(screen.getByRole('heading', { name: 'Invalid reset link' })).toBeTruthy();
    expect(wayOut('Back to sign-in')).toBe('/login');
  });

  it('may be left without a new password', async () => {
    await reset();

    expect(wayOut('Back to sign-in')).toBe('/login');
  });

  it('leads home whoever is signed in already', async () => {
    await reset('/reset?token=t1', { user: person('ana') });

    expect(wayOut('Continue to KROMA')).toBe('/');
  });

  it('sets the password with the code typed, without the spaces around it', async () => {
    await reset();
    type('One-time code', ' ABCD1234 ');
    type('New password (8+ characters)', 'long enough');

    await press('Set my new password');

    expect(redeemReset).toHaveBeenCalledExactlyOnceWith('t1', 'ABCD1234', 'long enough');
    expect(screen.getByRole('heading', { name: 'Password reset' })).toBeTruthy();
  });

  it('starts with the code a hand-copied link carries, on the password', async () => {
    await reset('/reset?token=t1&code=ABCD123X');

    expect(screen.getByDisplayValue('ABCD123X')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('New password (8+ characters)'));
  });

  it.each([
    ['ABCD123', 'long enough'],
    ['ABCD12345', 'long enough'],
    ['ABCD1234', 'shorter'],
  ])('sends nothing for the code %s and the password "%s"', async (code, password) => {
    await reset();
    type('One-time code', code);
    type('New password (8+ characters)', password);

    await act(async () => {
      fireEvent.submit(screen.getByLabelText('One-time code'));
    });

    expect(redeemReset).not.toHaveBeenCalled();
    expect(canPress('Set my new password')).toBe(false);
  });

  it('says it is saving while the server works', async () => {
    redeemReset.mockReturnValue(pendingAnswer<void>().promise);
    await reset('/reset?token=t1&code=ABCD123X');
    type('New password (8+ characters)', '8 at min');

    await press('Set my new password');

    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();
  });

  it('says the reset failed when the server refuses it', async () => {
    redeemReset.mockRejectedValue(new Error('400'));
    await reset('/reset?token=t1&code=ABCD123X');
    type('New password (8+ characters)', 'long enough');

    await press('Set my new password');

    expect(
      screen.getByText("Couldn't reset the password. Check the code, or ask for a new link."),
    ).toBeTruthy();
  });
});

const verify = (search = '?token=t1') =>
  visitRoute(VerifyEmailRoute, {
    path: '/verify-email',
    at: `/verify-email${search}`,
    client: { accounts: { checkEmailVerification, confirmEmailVerification } },
  });

describe('the email verification route', () => {
  beforeEach(() => {
    checkEmailVerification.mockResolvedValue({ valid: true, username: 'ana' });
    confirmEmailVerification.mockResolvedValue(undefined);
    config.mockResolvedValue({ mailRelayUrl: 'https://relay.test', serverName: 'Home' });
    vi.stubGlobal('fetch', async () => Response.json({ ...CONFIG, ...(await config()) }));
  });

  it('confirms nothing until the button is pressed', async () => {
    await verify();

    expect(checkEmailVerification).toHaveBeenCalledExactlyOnceWith('t1');
    expect(screen.getByRole('heading', { name: 'Confirm your email address' })).toBeTruthy();
    expect(screen.getByText('ana')).toBeTruthy();
    expect(wayOut('Back to sign-in')).toBe('/login');
    expect(confirmEmailVerification).not.toHaveBeenCalled();
    expect(config).not.toHaveBeenCalled();
  });

  it('says a link with no token is invalid', async () => {
    await verify('');

    expect(screen.getByRole('heading', { name: 'Invalid link' })).toBeTruthy();
    expect(wayOut('Back to sign-in')).toBe('/login');
  });

  it('confirms the address on a press', async () => {
    await verify();

    await press('Confirm my address');

    expect(confirmEmailVerification).toHaveBeenCalledExactlyOnceWith('t1');
    expect(screen.getByRole('heading', { name: 'Address confirmed' })).toBeTruthy();
  });

  it('says it is saving while the server works', async () => {
    confirmEmailVerification.mockReturnValue(pendingAnswer<void>().promise);
    await verify();

    await press('Confirm my address');

    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();
  });

  it('says the confirmation failed when the server refuses it', async () => {
    confirmEmailVerification.mockRejectedValue(new Error('400'));
    await verify();

    await press('Confirm my address');

    expect(screen.getByText('Confirmation failed')).toBeTruthy();
  });

  it('asks the owner to let this server write through the relay', async () => {
    await verify('?token=t1&activate=blob&ip=192.0.2.7');

    expect(
      screen.getByRole('heading', { name: 'Allow Home to send email through KROMA?' }),
    ).toBeTruthy();
    expect(
      screen.getByText(`Server ${window.location.host}, public address 192.0.2.7`),
    ).toBeTruthy();
    expect(screen.queryByText('ana')).toBeNull();
  });

  it('names only the host when the relay saw no address, and KROMA when it has no name', async () => {
    config.mockResolvedValue({ mailRelayUrl: 'https://relay.test' });

    await verify('?token=t1&activate=blob&ip=');

    expect(screen.getByText(`Server ${window.location.host}`)).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Allow KROMA to send email through KROMA?' }),
    ).toBeTruthy();
  });

  it('hands the answer to the relay, which finishes the verification', async () => {
    const sent: string[] = [];
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function record(
      this: HTMLFormElement,
    ) {
      sent.push(`${this.method} ${this.action}`);
    });
    await verify('?token=t1&activate=a%2Fb');

    await press('Allow this server');

    expect(sent).toEqual(['post https://relay.test/confirm/a%2Fb']);
    expect(confirmEmailVerification).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'knows no relay', answer: () => Promise.resolve({}) },
    { name: 'cannot be asked', answer: () => Promise.reject(new Error('offline')) },
  ])('confirms the address as usual when the server $name', async ({ answer }) => {
    config.mockImplementation(answer);

    await verify('?token=t1&activate=blob');

    expect(screen.getByRole('heading', { name: 'Confirm your email address' })).toBeTruthy();
    expect(screen.getByText('ana')).toBeTruthy();
  });

  it('reads an address with an empty activation as a plain confirmation', async () => {
    await verify('?token=t1&activate=');

    expect(screen.getByRole('heading', { name: 'Confirm your email address' })).toBeTruthy();
    expect(config).not.toHaveBeenCalled();
  });
});
