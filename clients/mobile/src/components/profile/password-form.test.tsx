// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const changePassword = vi.hoisted(() => vi.fn<(current: string, next: string) => Promise<void>>());

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => ({ accounts: { changePassword } }) }));

const { PasswordForm } = await import('./password-form.component');

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(`account.${name}`);

function fill(current: string, next: string, confirm = next) {
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <PasswordForm />
    </KitProvider>,
  );
  fireEvent.change(field('currentPassword'), { target: { value: current } });
  fireEvent.change(field('newPassword'), { target: { value: next } });
  fireEvent.change(field('confirmPassword'), { target: { value: confirm } });
}

const save = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'account.updatePassword' })));

afterEach(() => {
  cleanup();
  changePassword.mockReset();
});

describe('PasswordForm', () => {
  it('changes the password and forgets what was typed', async () => {
    changePassword.mockResolvedValue();
    fill('old-one', 'new-one');

    await save();

    expect(changePassword).toHaveBeenCalledExactlyOnceWith('old-one', 'new-one');
    expect(screen.getByText('account.profileSaved')).toBeTruthy();
    expect(field('currentPassword').value).toBe('');
    expect(field('newPassword').value).toBe('');
    expect(field('confirmPassword').value).toBe('');
  });

  it('asks nothing of the server when the two do not match', async () => {
    fill('old-one', 'new-one', 'new-two');

    await save();

    expect(screen.getByText('account.passwordMismatch')).toBeTruthy();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('keeps what was typed when the server refuses', async () => {
    changePassword.mockRejectedValue(new Error('403'));
    fill('wrong', 'new-one');

    await save();

    expect(screen.getByText('account.saveFailed')).toBeTruthy();
    expect(field('newPassword').value).toBe('new-one');
  });

  it.each([
    ['no current password', '', 'new-one'],
    ['a new one under four characters', 'old-one', 'new'],
  ])('sends nothing with %s', async (_case, current, next) => {
    fill(current, next);

    await save();

    expect(changePassword).not.toHaveBeenCalled();
  });

  it('is sent once while the server has not answered, the last note gone', async () => {
    changePassword.mockRejectedValueOnce(new Error('500'));
    fill('old-one', 'new-one');
    await save();
    changePassword.mockReturnValue(new Promise(() => undefined));

    await save();
    await save();

    expect(screen.queryByText('account.saveFailed')).toBeNull();
    expect(changePassword).toHaveBeenCalledTimes(2);
  });
});
