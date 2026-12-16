// @vitest-environment jsdom

import { Invite } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AdminPlatform, AdminPlatformContext } from '#admin/shared/platform/admin-platform';
import { stagePlatform } from '#admin/shared/platform/console.fixture';
import { PendingInvite } from '#admin/features/users/users-pending-invite.component';

const api = vi.hoisted(() => ({
  revokeInvite: vi.fn(),
  onChange: vi.fn(),
  copyText: vi.fn(),
}));

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdminHost: () => ({
    client: { accounts: { revokeInvite: api.revokeInvite, mailInvite: vi.fn() } },
    user: { email: 'owner@kroma.tv', permissions: ['users.manage'] },
  }),
}));

const INVITE = Invite.parse({
  token: 't1',
  permissions: ['playback'],
  createdAt: '2026-11-01T10:00:00Z',
  expiresAt: 1_800_000_000,
  used: false,
});

const inputHost = createInputTestHost();
const PLATFORM: AdminPlatform = {
  ...stagePlatform({}),
  handOver: { kind: 'copy', run: api.copyText },
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  inputHost.clearPressGuard();
  api.revokeInvite.mockResolvedValue(undefined);
  api.copyText.mockResolvedValue(true);
});

function show(inv = INVITE) {
  inputHost.render(
    <I18nProvider locale="en">
      <AdminPlatformContext value={PLATFORM}>
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          {onScreen(<PendingInvite inv={inv} onChange={api.onChange} />)}
        </KitProvider>
      </AdminPlatformContext>
    </I18nProvider>,
  );
}

function press(name: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('an invitation nobody has redeemed', () => {
  it('names the rights it grants in the reader language', () => {
    show({ ...INVITE, permissions: ['library.manage', 'playback'] });

    expect(screen.getByText('Playback, Library')).toBeTruthy();
  });

  it('opens the form that has the server send it by e-mail', async () => {
    show();

    press('Send by e-mail');

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Send the invitation by e-mail')).toBeTruthy();
  });

  it('copies its join link', async () => {
    show();

    press('Resend');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Link copied' })).toBeTruthy());
    expect(api.copyText).toHaveBeenCalledWith(expect.stringMatching(/\/join\?invite=t1$/));
  });

  it('takes it back and asks the list to refresh', async () => {
    show();

    press('Revoke');

    await waitFor(() => expect(api.onChange).toHaveBeenCalled());
    expect(api.revokeInvite).toHaveBeenCalledWith(INVITE.token);
  });
});

function buttonWidths(): string[] {
  return screen.getAllByRole('button').map((one) => getComputedStyle(one).width);
}

function dashedWells(): Element[] {
  return [...document.querySelectorAll('div')].filter(
    (one) => getComputedStyle(one).borderTopStyle === 'dashed',
  );
}

describe('an invitation row by the width it has', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('gives its words the room on a phone: small buttons and no envelope well', () => {
    windowWidth(390);

    show();

    expect(buttonWidths()).toEqual(['40px', '40px', '40px']);
    expect(dashedWells()).toHaveLength(0);
  });

  it('keeps the envelope well and full-size buttons at desk width', () => {
    windowWidth(1200);

    show();

    expect(buttonWidths()).toEqual(['50px', '50px', '50px']);
    expect(dashedWells()).toHaveLength(1);
  });
});
