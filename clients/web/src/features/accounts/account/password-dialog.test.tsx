// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasswordDialog } from './password-dialog.component';

const changePassword = vi.hoisted(() => vi.fn<(current: string, next: string) => Promise<void>>());

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: { accounts: { changePassword } } }),
}));

const { render } = createInputTestHost();
const onClose = vi.fn();

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const enter = () => act(async () => fireEvent.submit(field('Current password')));

function fill(current: string, next: string, confirm = next) {
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      {onScreen(<PasswordDialog onClose={onClose} />)}
    </KitProvider>,
  );
  fireEvent.change(field('Current password'), { target: { value: current } });
  fireEvent.change(field('New password'), { target: { value: next } });
  fireEvent.change(field('Confirm password'), { target: { value: confirm } });
}

afterEach(() => {
  cleanup();
  changePassword.mockReset();
  onClose.mockReset();
});

describe('PasswordDialog', () => {
  it('sends the new password on Enter, then closes', async () => {
    changePassword.mockResolvedValue();
    fill('old secret', 'new secret');

    await enter();

    expect(changePassword).toHaveBeenCalledExactlyOnceWith('old secret', 'new secret');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says why the server refuses, and stays open with what was typed', async () => {
    const refusal = new KromaApiError(401, 'failed (401)', { error: 'Wrong current password' });
    changePassword.mockRejectedValue(refusal);
    fill('wrong', 'new secret');

    await enter();

    expect(screen.getByText('Wrong current password')).toBeTruthy();
    expect(field('New password').value).toBe('new secret');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('is sent once, and stays open, while the server has not answered', async () => {
    changePassword.mockReturnValue(new Promise(() => undefined));
    fill('old secret', 'new secret');

    await enter();
    await enter();
    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(changePassword).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ['no current password', '', 'new secret', 'new secret'],
    ['a new one shorter than the server takes', 'old secret', 'seven c', 'seven c'],
    ['two new ones that differ', 'old secret', 'new secret', 'another one'],
  ])('sends nothing with %s', async (_case, ...typed) => {
    fill(...typed);

    await enter();

    expect(changePassword).not.toHaveBeenCalled();
  });

  it.each([
    ['aaaaaaa', 'Weak'],
    ['aaaaaaaa1', 'Fair'],
    ['aaaaaaaA1', 'Good'],
    ['aaaaaaA1!', 'Strong'],
  ])('says how strong %s is', (next, said) => {
    fill('old secret', next);

    expect(screen.getByText(said)).toBeTruthy();
  });

  it('says nothing of a mismatch once the two are the same', () => {
    fill('old secret', 'new secret');

    expect(screen.queryByText(/don.t match/)).toBeNull();
  });

  it('says nothing of the strength or a mismatch before anything is typed', () => {
    fill('old secret', '');

    expect(screen.queryByText('Weak')).toBeNull();
    expect(screen.queryByText(/don.t match/)).toBeNull();
  });
});
