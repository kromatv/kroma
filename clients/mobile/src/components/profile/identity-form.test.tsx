// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { KitProvider } from '@kromatv/ui/kit';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Identity {
  username: string;
  email: string;
}

const app = vi.hoisted((): { user: Identity | null } => ({ user: null }));
const update = vi.hoisted(() => vi.fn<(next: Identity) => Promise<{ user: Identity }>>());
const setUser = vi.hoisted(() => vi.fn());

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ accounts: { update } }),
  useSession: () => ({ user: app.user, setUser }),
}));

const { IdentityForm } = await import('./identity-form.component');

const LEO = { username: 'leo', email: 'leo@kroma.test' };

const field = (name: string) => screen.getByLabelText<HTMLInputElement>(`auth.${name}`);

function open(user: Identity | null = LEO) {
  app.user = user;
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <IdentityForm />
    </KitProvider>,
  );
}

const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

const save = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'common.save' })));

afterEach(() => {
  cleanup();
  update.mockReset();
  setUser.mockClear();
});

describe('IdentityForm', () => {
  it('opens on the name and the address of the person', () => {
    open();

    expect(field('username').value).toBe('leo');
    expect(field('email').value).toBe('leo@kroma.test');
  });

  it('saves both without the spaces around them, and shows the person saved', async () => {
    const saved = { username: 'Leo', email: 'leo@home.test' };
    update.mockResolvedValue({ user: saved });
    open();

    type('username', ' Leo ');
    type('email', ' leo@home.test ');
    await save();

    expect(update).toHaveBeenCalledExactlyOnceWith(saved);
    expect(setUser).toHaveBeenCalledExactlyOnceWith(saved);
    expect(screen.getByRole('status').textContent).toBe('account.profileSaved');
  });

  it.each([
    ['the address is taken', new KromaApiError(409, 'taken', { error: 'In use' }), 'In use'],
    ['the server fails', new KromaApiError(500, 'broken'), 'account.saveFailed'],
    ['nothing answers', new TypeError('offline'), 'account.saveFailed'],
  ])('says so when %s, the person unchanged', async (_case, cause, said) => {
    update.mockRejectedValue(cause);
    open();

    type('username', 'Leo');
    await save();

    expect(screen.getByRole('alert').textContent).toBe(said);
    expect(setUser).not.toHaveBeenCalled();
  });

  it('has nothing to save until something changed', async () => {
    open();

    await save();

    expect(update).not.toHaveBeenCalled();
  });

  it.each(['username', 'email'])('sends nothing with a blank %s', async (name) => {
    open();

    type(name, '  ');
    await save();

    expect(update).not.toHaveBeenCalled();
  });

  it('is blank with nobody signed in', () => {
    open(null);

    expect(field('username').value).toBe('');
    expect(field('email').value).toBe('');
  });
});
