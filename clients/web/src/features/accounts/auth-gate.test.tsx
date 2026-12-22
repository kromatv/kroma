// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginGate } from './auth-gate.component';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from './accounts-stage.fixture';

vi.mock('#web/features/accounts/login-settings.component', () => ({
  LoginSettings: () => <p>settings</p>,
}));

const config = vi.fn();
const users = vi.fn(async () => []);

function open(ready = { ready: true }) {
  return showPage(<LoginGate />, { client: { accounts: { config, users } }, auth: ready });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the sign-in screen', () => {
  it('stays blank until the server has said how it signs people in', async () => {
    config.mockReturnValue(pendingAnswer().promise);

    await open();

    expect(screen.queryByRole('main')).toBeNull();
  });

  it('stays blank until this device knows whether someone is signed in', async () => {
    config.mockResolvedValue({ publicUserList: true, hasAccounts: true });

    await open({ ready: false });

    expect(screen.queryByRole('main')).toBeNull();
  });

  it('opens on what the server allows', async () => {
    config.mockResolvedValue({ publicUserList: false, hasAccounts: true });

    await open();

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('settings')).toBeTruthy();
  });

  it('opens on the profiles when the server cannot be reached', async () => {
    config.mockRejectedValue(new Error('offline'));

    await open();

    expect(screen.getByText("Who's watching?")).toBeTruthy();
  });

  it('sends a server with no account yet to its setup', async () => {
    config.mockResolvedValue({ publicUserList: true, hasAccounts: false });

    const router = await open();

    expect(router.state.location.pathname).toBe('/setup');
    expect(router.state.location.search).toEqual({
      step: 'language',
      start: 'fresh',
      reached: 'language',
    });
  });
});
