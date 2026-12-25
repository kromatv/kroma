// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginGate } from './auth-gate.component';
import { showPage } from './accounts-stage.fixture';

vi.mock('#web/features/accounts/login-settings.component', () => ({
  LoginSettings: () => <p>settings</p>,
}));

const users = vi.fn(async () => []);

function open(config: ComponentProps<typeof LoginGate>['config'], auth = { ready: true }) {
  return showPage(<LoginGate config={config} />, { client: { accounts: { users } }, auth });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the sign-in screen', () => {
  it('stays blank until this device knows whether someone is signed in', async () => {
    await open({ publicUserList: true, hasAccounts: true }, { ready: false });

    expect(screen.queryByRole('main')).toBeNull();
  });

  it('opens on what the server allows', async () => {
    await open({ publicUserList: false, hasAccounts: true });

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('settings')).toBeTruthy();
  });

  it('opens on the profiles of a server that shows them', async () => {
    await open({ publicUserList: true, hasAccounts: true });

    expect(screen.getByText("Who's watching?")).toBeTruthy();
  });

  it('sends a server with no account yet to its setup', async () => {
    const router = await open({ publicUserList: true, hasAccounts: false });

    expect(router.state.location.pathname).toBe('/setup');
    expect(router.state.location.search).toEqual({
      step: 'language',
      start: 'fresh',
      reached: 'language',
    });
  });
});
