// @vitest-environment jsdom

import type { SessionInfo } from '@kromatv/client/accounts';
import { SessionId } from '@kromatv/client/accounts';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { showPage } from '#web/features/accounts/accounts-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { SessionRow } from './session-row.component';

const onRevoke = vi.fn();

const NEVER_SEEN: SessionInfo = {
  id: SessionId.parse('a'),
  userAgent: null,
  createdAt: '2026-11-01T10:00:00Z',
  lastSeen: '2026-11-14T10:00:00Z',
  current: false,
};

function show(over: Partial<SessionInfo> = {}) {
  return showPage(
    <SessionRow session={{ ...NEVER_SEEN, ...over }} revoking={false} onRevoke={onRevoke} />,
  );
}

const openDetails = () => press(/^Details for/);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a signed-in device', () => {
  it('keeps its details closed until its row is pressed, and closes them again', async () => {
    await show();
    expect(screen.queryByText('IP address')).toBeNull();

    await openDetails();
    expect(screen.getByText('IP address')).toBeTruthy();

    await openDetails();
    expect(screen.queryByText('IP address')).toBeNull();
  });

  it('says what the server never recorded', async () => {
    await show();

    await openDetails();

    expect(screen.getAllByText('Unknown device')).toHaveLength(2);
    expect(screen.getAllByText('Not recorded')).toHaveLength(4);
  });

  it('names the app, the address and the road it came by', async () => {
    await show({
      app: { shell: 'webos', version: '0.1.39' },
      address: '192.168.1.9',
      via: 'lan',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
    });

    await openDetails();

    expect(screen.getByText('webos 0.1.39')).toBeTruthy();
    expect(screen.getByText('192.168.1.9')).toBeTruthy();
    expect(screen.getByText(/^Version 0\.1\.39 · .* · 192\.168\.1\.9$/)).toBeTruthy();
    expect(screen.queryByText('Not recorded')).toBeNull();
  });

  it('is signed out from its details', async () => {
    await show();
    await openDetails();

    await press('Sign this device out');

    expect(onRevoke).toHaveBeenCalledOnce();
  });

  it('is marked as this one, which its details never sign out', async () => {
    await show({ current: true, outdated: true });

    await openDetails();

    expect(screen.getByText('This device')).toBeTruthy();
    expect(screen.getByText('Outdated')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign this device out' })).toBeNull();
  });
});
