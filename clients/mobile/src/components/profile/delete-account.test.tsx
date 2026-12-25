// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  signOut: vi.fn(),
  remove: vi.fn((_itemId: string) => Promise.resolve()),
}));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ signOut: phone.signOut }) }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    entries: [{ itemId: 'dune' }, { itemId: 'alien' }],
    remove: phone.remove,
  }),
}));
vi.mock('@kromatv/app', () => ({
  DeleteAccountDialog: (shown: { onDeleted: () => void; onClose: () => void }) => (
    <div role="dialog">
      <button type="button" onClick={shown.onDeleted}>
        deleted
      </button>
      <button type="button" onClick={shown.onClose}>
        close
      </button>
    </div>
  ),
}));

const { DeleteAccount } = await import('./delete-account.component');

const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

async function ask() {
  render(<DeleteAccount />);
  await press('account.delete');
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DeleteAccount', () => {
  it('leaves the account alone until the dialog says it is deleted', async () => {
    await ask();

    await press('close');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(phone.signOut).not.toHaveBeenCalled();
  });

  it('takes the downloads off the phone, then the account', async () => {
    await ask();

    await press('deleted');

    expect(phone.remove.mock.calls).toEqual([['dune'], ['alien']]);
    expect(phone.signOut).toHaveBeenCalledTimes(1);
  });

  it('signs out even when a file will not go', async () => {
    phone.remove.mockRejectedValueOnce(new Error('busy'));
    await ask();

    await press('deleted');

    expect(phone.signOut).toHaveBeenCalledTimes(1);
  });
});
