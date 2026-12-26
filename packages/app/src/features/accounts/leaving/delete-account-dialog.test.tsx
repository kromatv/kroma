import type { AccountDeletion } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { DeleteAccountDialog } from './delete-account-dialog.component';

const inputHost = createInputTestHost();

const onDeleted = vi.fn();
const onClose = vi.fn();
const deleted = vi.fn<(body: unknown) => Response | Promise<Response>>();

const WITH_PASSWORD: AccountDeletion = { needsPassword: true, onlyAdmin: false };

const refusal = (status: number, error: string) => Response.json({ error }, { status });

function open(asked: () => Response) {
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    return request.method === 'DELETE' ? deleted(await request.json()) : asked();
  };
  const client = createQueryClient({ baseUrl: 'http://kroma.test', fetch });
  const platform = testPlatform({ client });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  inputHost.render(
    <AppPlatformContext value={platform}>
      <QueryClientProvider client={cache}>
        <I18nProvider locale="en">
          <KitProvider config={{ entry: { physicalKeyboard: true } }}>
            <DeleteAccountDialog onDeleted={onDeleted} onClose={onClose} />
          </KitProvider>
        </I18nProvider>
      </QueryClientProvider>
    </AppPlatformContext>,
  );
}

const asking = (answer: AccountDeletion) => open(() => Response.json(answer));

const confirm = () => screen.queryByRole('button', { name: 'Delete my account' });

async function press(name: string) {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole('button', { name })));
}

async function typePassword(value: string) {
  const field = await screen.findByLabelText('Password');
  fireEvent.change(field, { target: { value } });
}

afterEach(() => {
  vi.resetAllMocks();
});

describe('an account with a password', () => {
  it('is deleted with it, and the shell is told once it is gone', async () => {
    deleted.mockResolvedValue(new Response(null, { status: 204 }));
    asking(WITH_PASSWORD);
    await typePassword('hunter2');

    await press('Delete my account');

    expect(deleted).toHaveBeenCalledExactlyOnceWith({ password: 'hunter2' });
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it('is deleted on Enter too', async () => {
    deleted.mockResolvedValue(new Response(null, { status: 204 }));
    asking(WITH_PASSWORD);
    await typePassword('hunter2');

    fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Enter' });

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it('sends nothing before the password is typed', async () => {
    asking(WITH_PASSWORD);
    const field = await screen.findByLabelText('Password');

    await press('Delete my account');
    fireEvent.keyDown(field, { key: 'Enter' });

    expect(deleted).not.toHaveBeenCalled();
  });

  it('stays when the server refuses the password, and says why', async () => {
    deleted.mockResolvedValue(refusal(401, 'Current password is incorrect'));
    asking(WITH_PASSWORD);
    await typePassword('nope');

    await press('Delete my account');

    expect(await screen.findByText('Current password is incorrect')).toBeTruthy();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('cannot be left while it is being deleted', async () => {
    deleted.mockReturnValue(new Promise(() => undefined));
    asking(WITH_PASSWORD);
    await typePassword('hunter2');
    await press('Delete my account');
    await vi.waitFor(() => {
      const cancel = screen.getByRole('button', { name: 'Cancel' });
      expect(cancel.getAttribute('aria-disabled')).toBe('true');
    });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('an account that signs in without a password', () => {
  const WITHOUT: AccountDeletion = { needsPassword: false, onlyAdmin: false };

  it('is deleted on the press alone', async () => {
    deleted.mockResolvedValue(new Response(null, { status: 204 }));
    asking(WITHOUT);
    await vi.waitFor(() => expect(confirm()?.getAttribute('aria-disabled')).not.toBe('true'));

    await press('Delete my account');

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('reads why it was refused', async () => {
    deleted.mockResolvedValue(refusal(409, 'Hand the server over first'));
    asking(WITHOUT);
    await vi.waitFor(() => expect(confirm()?.getAttribute('aria-disabled')).not.toBe('true'));

    await press('Delete my account');

    expect(await screen.findByText('Hand the server over first')).toBeTruthy();
  });
});

describe('an account that cannot be deleted now', () => {
  it('is told to hand the server over when nobody else can run it', async () => {
    asking({ needsPassword: true, onlyAdmin: true });

    expect(await screen.findByText(/^You're the only person who can run this server/)).toBeTruthy();
    expect(confirm()).toBeNull();
    await press('Cancel');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers only the way out when the server cannot say what it asks', async () => {
    open(() => refusal(404, 'not found'));

    expect(await screen.findByText('That did not go through. Try again.')).toBeTruthy();
    expect(confirm()).toBeNull();
  });
});
