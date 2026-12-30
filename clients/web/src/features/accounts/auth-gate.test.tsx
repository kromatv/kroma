import { appLink } from '@kromatv/site-meta';
import { screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LoginGate } from './auth-gate.component';
import { showPage } from './accounts-stage.fixture';

vi.mock('#web/features/accounts/login-settings.component', () => ({
  LoginSettings: () => <p>settings</p>,
}));

const users = vi.fn(async () => []);

function open(config: ComponentProps<typeof LoginGate>['config'], auth = { ready: true }) {
  return showPage(<LoginGate config={config} />, { client: { accounts: { users } }, auth });
}

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Version/26.1 Mobile Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143 Safari/537.36';

const wayToTheApp = () => screen.queryByRole('link', { name: 'Open in the KROMA app' });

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

describe('the way from the sign-in screen to the app', () => {
  it('leads a phone to the page the person was on their way to', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    window.history.replaceState(null, '', '/login?redirect=%2Fmovies%2F42');

    await open({ publicUserList: true, hasAccounts: true });

    expect(wayToTheApp()).toHaveProperty('href', appLink(`${window.location.origin}/movies/42`));
  });

  it('is not offered on a computer', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC);

    await open({ publicUserList: true, hasAccounts: true });

    expect(wayToTheApp()).toBeNull();
  });
});
