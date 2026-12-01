// @vitest-environment jsdom
import { moduleHost } from '@kromatv/module-sdk/testing';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { VpnAdminView } from './schemas';
import { VpnCard } from './vpn-page.component';

const VIEW: VpnAdminView = {
  provider: null,
  saved: [],
  routerSlots: 4,
  wgConfigured: true,
  bridgeRunning: true,
  localPort: 25345,
  status: null,
};

const inputHost = createInputTestHost();

function renderCard(status: unknown) {
  const host = moduleHost({ 'GET /vpn': status });
  inputHost.render(<VpnCard />, { wrapper: host.wrapper });
}

async function runTest(answer: unknown) {
  const host = moduleHost({ 'GET /vpn': VIEW, 'POST /vpn/test': answer });
  inputHost.render(<VpnCard />, { wrapper: host.wrapper });
  fireEvent.click(await screen.findByRole('button', { name: 'vpn.test' }));
  return host;
}

beforeEach(() => {
  inputHost.clearPressGuard();
});

afterEach(cleanup);

describe('VpnCard', () => {
  it('shows the exit a sealed test went out through', async () => {
    const host = await runTest({ sealed: true, proxiedIp: '198.51.100.2', directIp: null });

    expect(await screen.findByText('vpn.sealed {"ip":"198.51.100.2"}')).toBeTruthy();
    expect(host.requests.map((request) => request.route)).toContain('POST /vpn/test');
  });

  it('says why a test found the traffic unsealed', async () => {
    await runTest({ sealed: false, error: 'no VPN proxy configured' });

    expect(await screen.findByText('no VPN proxy configured')).toBeTruthy();
  });

  it('shows what the server said when the test failed', async () => {
    await runTest(new Error('the bridge is down'));

    expect(await screen.findByText('the bridge is down')).toBeTruthy();
  });

  it('offers a retry when the status cannot be read', async () => {
    renderCard(new Error('the module is down'));

    expect(await screen.findByRole('button', { name: 'error.retry' })).toBeTruthy();
  });

  it('offers to configure a VPN when none is set, with nothing to test', async () => {
    renderCard({ ...VIEW, wgConfigured: false });

    expect(await screen.findByRole('button', { name: 'vpn.configure' })).toBeTruthy();
    expect(screen.getByText('vpn.modeOff')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'vpn.test' })).toBeNull();
  });

  it('opens the provider dialog from the reconfigure button', async () => {
    renderCard(VIEW);

    fireEvent.click(await screen.findByRole('button', { name: 'vpn.reconfigure' }));

    expect(await screen.findByText('vpn.modalTitle')).toBeTruthy();
  });
});
