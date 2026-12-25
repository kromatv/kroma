// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { open, pick, press, pressOn } from './stage.fixture';
import { MULLVAD, PLACES, saved, vpnView } from './vpn.fixture';
import { VpnCard } from './vpn-card.component';

const card = (status: unknown) => open(<VpnCard />, { 'GET /vpn': status });

async function runTest(answer: unknown) {
  const host = await open(<VpnCard />, { 'GET /vpn': vpnView(), 'POST /vpn/test': answer });
  await press('vpn.test');
  return host;
}

afterEach(cleanup);

describe('VpnCard', () => {
  it('shows the exit a sealed test went out through', async () => {
    const host = await runTest({ sealed: true, proxiedIp: '198.51.100.2', directIp: null });

    expect(screen.getByText('vpn.sealed {"ip":"198.51.100.2"}')).toBeTruthy();
    expect(host.requests.map((request) => request.route)).toContain('POST /vpn/test');
  });

  it('says why a test found the traffic unsealed', async () => {
    await runTest({ sealed: false, error: 'no VPN proxy configured' });

    expect(screen.getByText('no VPN proxy configured')).toBeTruthy();
  });

  it('shows what the server said when the test failed', async () => {
    await runTest(new Error('the bridge is down'));

    expect(screen.getByText('the bridge is down')).toBeTruthy();
  });

  it('offers a retry when the status cannot be read', async () => {
    await card(new Error('the module is down'));

    expect(screen.getByRole('button', { name: 'error.retry' })).toBeTruthy();
  });

  it('offers to configure a VPN when none is set, with nothing to test', async () => {
    await card(vpnView({ wgConfigured: false }));

    expect(screen.getByRole('button', { name: 'vpn.configure' })).toBeTruthy();
    expect(screen.getByText('vpn.modeOff')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'vpn.test' })).toBeNull();
  });

  it('keeps the provider dialog away until it is asked for', async () => {
    await card(vpnView());

    expect(screen.queryByText('vpn.modalTitle')).toBeNull();
  });

  it('opens the provider dialog from the reconfigure button', async () => {
    await card(vpnView());

    await press('vpn.reconfigure');

    expect(screen.getByText('vpn.modalTitle')).toBeTruthy();
  });

  it('says which address the server has outside the tunnel', async () => {
    await runTest({ sealed: true, proxiedIp: null, directIp: '192.0.2.1' });

    expect(
      screen.getByText('vpn.sealed {"ip":"?"} · vpn.directIp {"ip":"192.0.2.1"}'),
    ).toBeTruthy();
  });

  it('calls the traffic unsealed when a test gives no reason', async () => {
    await runTest({ sealed: false });

    expect(screen.getByText('vpn.notSealed')).toBeTruthy();
  });

  it.each([
    ['up', true, 'vpn.bridgeUp'],
    ['down', false, 'vpn.bridgeDown'],
  ])('says the bridge is %s', async (_, bridgeRunning, text) => {
    await card(vpnView({ bridgeRunning }));

    expect(screen.getByText(text)).toBeTruthy();
  });

  it.each([
    [
      'the Mullvad city and server',
      MULLVAD,
      'vpn.modeMullvad {"place":"Sweden, Gothenburg","server":"se-got-wg-001"}',
    ],
    [
      'the Mullvad country when no city was picked',
      { ...MULLVAD, city: null, cityName: null },
      'vpn.modeMullvad {"place":"Sweden","server":"se-got-wg-001"}',
    ],
    [
      'the Proton server',
      { kind: 'proton' as const, server: 'CH#3', portForwarding: false },
      'vpn.modeProton {"server":"CH#3"}',
    ],
    [
      'Proton alone when the file named no server',
      { kind: 'proton' as const, server: null, portForwarding: false },
      'vpn.modeProtonUnnamed',
    ],
    ['the local port of any other config', null, 'vpn.modeWireguard {"port":"25345"}'],
  ])('names %s', async (_, provider, text) => {
    await card(vpnView({ provider }));

    expect(screen.getByText(text)).toBeTruthy();
  });

  it('reads the status again and drops the last test once another config is in use', async () => {
    const kept = [saved('home', { active: true }), saved('work')];
    const host = await open(<VpnCard />, {
      'GET /vpn': vpnView({ saved: kept }),
      'POST /vpn/test': { sealed: false },
      'POST /vpn/saved/work/use': { saved: kept },
    });

    await press('vpn.test');
    await pick('vpn.savedSwitch', 'work');

    expect(host.requests.at(-1)?.route).toBe('GET /vpn');
    expect(screen.queryByText('vpn.notSealed')).toBeNull();
  });

  it('keeps the last test when a tunnel is given to the router', async () => {
    const kept = [saved('home', { active: true }), saved('work')];
    const host = await open(<VpnCard />, {
      'GET /vpn': vpnView({ saved: kept }),
      'POST /vpn/test': { sealed: false },
      'PUT /vpn/saved/work/network': { saved: kept },
    });

    await press('vpn.test');
    await pressOn(screen.getByRole('checkbox', { name: /^work/ }));

    expect(host.requests.at(-1)?.route).toBe('GET /vpn');
    expect(screen.getByText('vpn.notSealed')).toBeTruthy();
  });

  it('puts the dialog away once a config is saved', async () => {
    await open(<VpnCard />, {
      'GET /vpn': vpnView({ provider: MULLVAD }),
      'GET /vpn/mullvad/locations': PLACES,
      'POST /vpn/mullvad': { provider: MULLVAD },
    });

    await press('vpn.reconfigure');
    await press('vpn.mullvadSwitch');

    expect(screen.queryByText('vpn.modalTitle')).toBeNull();
  });
});
