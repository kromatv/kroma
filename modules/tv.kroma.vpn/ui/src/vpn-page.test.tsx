// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { createElement, Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import vpnModule from './module';
import { open } from './stage.fixture';
import { vpnView } from './vpn.fixture';
import VpnPage from './vpn-page.component';

const ANSWERS = { 'GET /vpn': vpnView(), 'GET /vpn/bandwidth?range=24h': null };

afterEach(cleanup);

describe('the VPN page', () => {
  it('shows the tunnel and its traffic to an account that manages the settings', async () => {
    await open(<VpnPage />, ANSWERS);

    expect(screen.getByText('admin.vpnSub')).toBeTruthy();
    expect(screen.getByText('vpn.title')).toBeTruthy();
    expect(screen.getByText('vpnBandwidth.title')).toBeTruthy();
  });

  it('asks the server nothing for an account that does not', async () => {
    const host = await open(<VpnPage />, ANSWERS, { permissions: ['requests.manage'] });

    expect(screen.queryByText('vpn.title')).toBeNull();
    expect(host.requests).toEqual([]);
  });

  it('sits in the acquisition menu of an account that manages the settings', () => {
    expect(vpnModule.navItems).toEqual([
      expect.objectContaining({
        to: '/admin/vpn',
        section: 'acquisition',
        requires: 'settings.manage',
      }),
    ]);
  });

  it('waits behind a lazy boundary, outside the bundle of the console', () => {
    const [route] = vpnModule.routes ?? [];

    render(<Suspense fallback="pending">{createElement(route?.component ?? 'div')}</Suspense>);

    expect(document.body.textContent).toBe('pending');
  });
});
