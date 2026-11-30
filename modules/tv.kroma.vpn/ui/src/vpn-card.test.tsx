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
});
