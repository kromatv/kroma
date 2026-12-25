// @vitest-environment jsdom

import { echoT } from '@kromatv/module-sdk/testing';
import type { VpnBandwidthTotals, VpnBandwidthView } from '@kromatv/module-vpn/schemas';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DownloadsVpnBanner } from './downloads-vpn-banner.component';
import { open } from './module-stage.fixture';

const UP = { connected: true, exitIp: '198.51.100.2', paused: false };
const DOWN = { connected: false, exitIp: null, paused: false };
const STILL: VpnBandwidthView = {
  range: '24h',
  startedAt: 0,
  stepSecs: 60,
  bridgeConfigured: true,
  series: {
    sealedDown: [],
    sealedUp: [],
    unsealedDown: [],
    unsealedUp: [],
    bypassDown: [],
    bypassUp: [],
    unsealedSecs: [],
  },
  totals: {
    sealedDownBytes: 0,
    sealedUpBytes: 0,
    unsealedDownBytes: 0,
    unsealedUpBytes: 0,
    bypassDownBytes: 0,
    bypassUpBytes: 0,
    sealedSecs: 0,
    unsealedSecs: 0,
  },
};

const bannerAfter = (moved: Partial<VpnBandwidthTotals>) =>
  open(<DownloadsVpnBanner vpn={UP} />, {
    answers: {
      'GET /downloads/bandwidth?range=24h': { ...STILL, totals: { ...STILL.totals, ...moved } },
    },
  });

const kilobytes = (size: number) => ({
  total: echoT('format.size.kilobytes', { size: String(size) }),
});

afterEach(cleanup);

describe('the word on the tunnel above the queue', () => {
  it.each([
    ['the exit of a tunnel that is up', UP, echoT('downloads.vpnOk', { ip: '198.51.100.2' })],
    ['a queue held back by the tunnel', { ...DOWN, paused: true }, 'downloads.vpnBlocked'],
    ['a tunnel that is down', DOWN, 'downloads.vpnDown'],
  ])('names %s', async (_, vpn, message) => {
    await open(<DownloadsVpnBanner vpn={vpn} />);

    expect(screen.getByText(message)).toBeTruthy();
  });

  it('counts what went through the tunnel both ways in a day', async () => {
    await bannerAfter({ sealedDownBytes: 3072, sealedUpBytes: 1024 });

    expect(screen.getByText(echoT('downloads.vpnSealedDay', kilobytes(4)))).toBeTruthy();
  });

  it('says what left outside the tunnel first', async () => {
    await bannerAfter({ sealedDownBytes: 9216, unsealedDownBytes: 2048, unsealedUpBytes: 1024 });

    expect(screen.getByText(echoT('downloads.vpnUnsealedDay', kilobytes(3)))).toBeTruthy();
    expect(screen.queryByText(/vpnSealedDay/)).toBeNull();
  });

  it('counts nothing on a day when nothing moved', async () => {
    await bannerAfter({});

    expect(screen.queryByText(/Day/)).toBeNull();
  });
});
