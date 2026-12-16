// @vitest-environment jsdom

import { createStyleTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BandwidthChart } from './bandwidth-chart.component';
import type { VpnBandwidthView } from './schemas';

const styleHost = createStyleTestHost();

const TOTALS = {
  sealedDownBytes: 0,
  sealedUpBytes: 0,
  unsealedDownBytes: 0,
  unsealedUpBytes: 0,
  bypassDownBytes: 0,
  bypassUpBytes: 0,
  sealedSecs: 0,
  unsealedSecs: 0,
};

function view(sealedDown: number[]): VpnBandwidthView {
  const zeros = sealedDown.map(() => 0);
  return {
    range: '24h',
    startedAt: 1_700_000_000,
    stepSecs: 3600,
    series: {
      sealedDown,
      sealedUp: zeros,
      unsealedDown: zeros,
      unsealedUp: zeros,
      bypassDown: zeros,
      bypassUp: zeros,
      unsealedSecs: zeros,
    },
    totals: { ...TOTALS, sealedDownBytes: sealedDown.reduce((sum, bytes) => sum + bytes, 0) },
    bridgeConfigured: true,
  };
}

function chart(sealedDown: number[]) {
  styleHost.render(onScreen(<BandwidthChart view={view(sealedDown)} direction="down" />));
}

function scaleLabels(): string[] {
  return screen.queryAllByText(/^\d+(\.\d)? (B|KB|MB)$/).map((label) => label.textContent ?? '');
}

afterEach(cleanup);

describe('the tunnel bandwidth chart', () => {
  it('draws the zero line alone when no byte moved', () => {
    chart([0, 0, 0]);

    expect(scaleLabels()).toEqual(['0 B']);
  });

  it('labels a trickle of bytes with distinct round sizes', () => {
    chart([1, 0, 1]);

    expect(scaleLabels()).toEqual(['0 B', '1 KB', '2 KB', '3 KB', '4 KB']);
  });

  it('gives the total its own line under the chart', () => {
    chart([1024, 1024]);

    expect(screen.getByText('vpnBandwidth.throughTunnel')).toBeTruthy();
  });
});
