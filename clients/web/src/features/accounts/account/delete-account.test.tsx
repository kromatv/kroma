// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { showPage } from '#web/features/accounts/accounts-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { DeleteAccount } from './delete-account.component';

vi.mock('@kromatv/app', async (actual) => ({
  ...(await actual<typeof import('@kromatv/app')>()),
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

const logout = vi.fn(() => Promise.resolve());

async function ask() {
  await showPage(<DeleteAccount />, { auth: { logout } });
  await press('Delete my account');
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DeleteAccount', () => {
  it('keeps the session when the person changes their mind', async () => {
    await ask();

    await press('close');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(logout).not.toHaveBeenCalled();
  });

  it('signs the browser out once the account is gone', async () => {
    await ask();

    await press('deleted');

    expect(logout).toHaveBeenCalledTimes(1);
  });
});
