// @vitest-environment jsdom

import { echoT } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SealBanner } from './seal-banner.component';
import { open } from './stage.fixture';
import { bandwidthView, kilobytes } from './vpn.fixture';

afterEach(cleanup);

describe('the seal banner', () => {
  it.each([
    ['that there is no bridge', { bridgeConfigured: false }, 'vpnBandwidth.noBridge'],
    [
      'how much left outside the tunnel',
      { totals: { unsealedDownBytes: 1024, unsealedUpBytes: 1024 } },
      echoT('vpnBandwidth.leaked', { total: kilobytes(2) }),
    ],
    [
      'how long the tunnel was down',
      { totals: { unsealedSecs: 120 } },
      echoT('vpnBandwidth.gap', { duration: echoT('format.uptimeMinutes', { minutes: 2 }) }),
    ],
    ['that nothing left the tunnel', {}, 'vpnBandwidth.sealed'],
  ])('says %s', async (_, over, text) => {
    await open(<SealBanner view={bandwidthView(over)} />);

    expect(screen.getByText(text)).toBeTruthy();
  });

  it.each([
    ['interrupts a reader when bytes left the tunnel', { unsealedDownBytes: 1 }, 'alert'],
    ['waits for a pause to say the tunnel held', {}, 'status'],
  ])('%s', async (_, totals, role) => {
    await open(<SealBanner view={bandwidthView({ totals })} />);

    expect(screen.getByRole(role)).toBeTruthy();
  });

  it('says a gap where nothing leaked without interrupting', async () => {
    await open(<SealBanner view={bandwidthView({ totals: { unsealedSecs: 60 } })} />);

    expect(screen.queryByRole('alert') ?? screen.queryByRole('status')).toBeNull();
  });

  it('counts what another client moved beside the bridge', async () => {
    await open(<SealBanner view={bandwidthView({ totals: { bypassUpBytes: 1 } })} />);

    const total = echoT('format.size.bytes', { size: '1' });
    expect(screen.getByText(echoT('vpnBandwidth.bypassed', { total }))).toBeTruthy();
  });

  it('says nothing of another client when none moved a byte', async () => {
    await open(<SealBanner view={bandwidthView()} />);

    expect(screen.queryByText(/vpnBandwidth\.bypassed/)).toBeNull();
  });
});
