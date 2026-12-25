// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DeleteAccountDialogProps } from './delete-account-dialog.component';

vi.mock('./delete-account-dialog.component', () => ({
  DeleteAccountDialog: ({ onDeleted, onClose }: DeleteAccountDialogProps) => (
    <div role="dialog">
      <button type="button" onClick={onDeleted}>
        deleted
      </button>
      <button type="button" onClick={onClose}>
        close
      </button>
    </div>
  ),
}));

const { DeleteAccount } = await import('./delete-account.component');

const onDeleted = vi.fn();

const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

async function ask() {
  render(
    <I18nProvider locale="en">
      <DeleteAccount onDeleted={onDeleted} />
    </I18nProvider>,
  );
  await press('Delete my account');
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DeleteAccount', () => {
  it('keeps the account when the person changes their mind', async () => {
    await ask();

    await press('close');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('tells the shell once the account is gone', async () => {
    await ask();

    await press('deleted');

    expect(onDeleted).toHaveBeenCalledTimes(1);
  });
});
