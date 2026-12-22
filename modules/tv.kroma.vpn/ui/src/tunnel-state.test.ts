import { describe, expect, it } from 'vitest';
import { tunnelState } from './tunnel-state';
import { vpnView } from './vpn.fixture';

const UP = { connected: true, exitIp: null, paused: false };
const DOWN = { ...UP, connected: false };

describe('the state of the tunnel', () => {
  it('is off while nothing is configured, whatever the last status said', () => {
    expect(tunnelState(vpnView({ wgConfigured: false, status: UP }))).toBe('off');
  });

  it('is up once the kill switch sees it connected', () => {
    expect(tunnelState(vpnView({ status: UP }))).toBe('up');
  });

  it('is down while it is not connected or nothing is known yet', () => {
    expect(tunnelState(vpnView({ status: DOWN }))).toBe('down');
    expect(tunnelState(vpnView({ status: null }))).toBe('down');
  });
});
