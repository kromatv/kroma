// @vitest-environment jsdom

import type { DeleteAccountProps } from '@kromatv/app';
import type { User } from '@kromatv/client/accounts';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { showPage } from '#web/features/accounts/accounts-stage.fixture';
import { AuthContext, useAuth } from '#web/shared/lib/providers/auth-context';
import { pendingAnswer, person, press } from '#web/shared/lib/providers/page-stage.fixture';
import { ProfileSection } from './profile-section.component';

vi.mock('@kromatv/app', async (actual) => ({
  ...(await actual<typeof import('@kromatv/app')>()),
  DeleteAccount: ({ onDeleted }: DeleteAccountProps) => (
    <button type="button" onClick={onDeleted}>
      Deleted
    </button>
  ),
}));

const update = vi.fn();
const updateUser = vi.fn();
const logout = vi.fn(() => Promise.resolve());

const ADA: User = { ...person('ada'), username: 'Ada Lovelace', email: 'ada@kroma.test' };

function open(user: User | null = ADA) {
  return showPage(<ProfileSection />, {
    client: { accounts: { update } },
    auth: { user, updateUser, logout },
  });
}

function BeforeTheAccount() {
  const auth = useAuth();
  const [user, setUser] = useState<User | null>(null);
  const arrived = useMemo(() => ({ ...auth, user }), [auth, user]);
  return (
    <AuthContext.Provider value={arrived}>
      <button type="button" onClick={() => setUser(ADA)}>
        Arrive
      </button>
      <ProfileSection />
    </AuthContext.Provider>
  );
}

const save = () => screen.getByRole('button', { name: 'Save' });

function rewrite(shown: string, value: string) {
  fireEvent.change(screen.getByDisplayValue(shown), { target: { value } });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the personal information card', () => {
  it('has nothing to save until a field changes', async () => {
    await open();

    expect(save().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(/^Your name appears on your requests/)).toBeTruthy();
  });

  it('saves only the field that changed, and takes the server at its word', async () => {
    update.mockResolvedValue({ user: { username: 'Ada', email: 'ada@kroma.test' } });
    await open();
    rewrite('Ada Lovelace', ' Ada B. ');

    await press('Save');

    expect(update).toHaveBeenCalledWith({ username: 'Ada B.' });
    expect(updateUser).toHaveBeenCalledWith({ username: 'Ada', email: 'ada@kroma.test' });
    expect(screen.getByDisplayValue('Ada')).toBeTruthy();
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('saves a new address on its own', async () => {
    update.mockResolvedValue({ user: { username: 'Ada Lovelace', email: 'ada@home.test' } });
    await open();
    rewrite('ada@kroma.test', 'ada@home.test');

    await press('Save');

    expect(update).toHaveBeenCalledWith({ email: 'ada@home.test' });
  });

  it('saves both fields together when both changed', async () => {
    update.mockResolvedValue({ user: { username: 'Ada', email: 'ada@home.test' } });
    await open();
    rewrite('Ada Lovelace', 'Ada');
    rewrite('ada@kroma.test', 'ada@home.test');

    await press('Save');

    expect(update).toHaveBeenCalledWith({ username: 'Ada', email: 'ada@home.test' });
  });

  it.each([
    ['name', 'Ada Lovelace'],
    ['address', 'ada@kroma.test'],
  ])('will not save an empty %s', async (_field, shown) => {
    await open();

    rewrite(shown, '  ');

    expect(save().getAttribute('aria-disabled')).toBe('true');
  });

  it('says it is saving until the server has answered', async () => {
    const answer = pendingAnswer<object>();
    update.mockReturnValue(answer.promise);
    await open();
    rewrite('Ada Lovelace', 'Ada');

    await press('Save');

    expect(save().getAttribute('aria-busy')).toBe('true');
    await act(async () => answer.answer({ user: { username: 'Ada', email: 'ada@kroma.test' } }));
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('keeps what was typed and says so when the server refuses', async () => {
    update.mockRejectedValue(new Error('nope'));
    await open();
    rewrite('Ada Lovelace', 'Ada');

    await press('Save');

    expect(screen.getByText("Couldn't save")).toBeTruthy();
    expect(screen.getByDisplayValue('Ada')).toBeTruthy();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('sends nothing on Enter while nothing changed', async () => {
    await open();
    const form = screen.getByDisplayValue('Ada Lovelace').closest('form');

    const reloads = fireEvent.submit(form ?? document.body);

    expect(reloads).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('fills the fields when the account arrives after the page', async () => {
    await showPage(<BeforeTheAccount />);

    await press('Arrive');

    expect(screen.getByDisplayValue('Ada Lovelace')).toBeTruthy();
    expect(screen.getByDisplayValue('ada@kroma.test')).toBeTruthy();
  });

  it('draws nothing for a signed-out visitor', async () => {
    await open(null);

    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('the end of the personal information page', () => {
  it('signs the browser out once the account is gone', async () => {
    await open();

    await press('Deleted');

    expect(logout).toHaveBeenCalledTimes(1);
  });
});
