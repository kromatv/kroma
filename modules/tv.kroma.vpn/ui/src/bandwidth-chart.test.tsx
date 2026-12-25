// @vitest-environment jsdom

import { createStyleTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BandwidthChart } from './bandwidth-chart.component';
import { bandwidthView } from './vpn.fixture';

const styleHost = createStyleTestHost();

function chart(sealedDown: number[]) {
  const view = bandwidthView({ series: { sealedDown } });
  styleHost.render(onScreen(<BandwidthChart view={view} direction="down" />));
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

  it('names a bucket by the day it opens on', () => {
    const view = bandwidthView({
      startedAt: Date.UTC(2026, 2, 9, 11) / 1000,
      series: { sealedDown: [1024] },
    });

    styleHost.render(onScreen(<BandwidthChart view={view} direction="down" />));

    expect(screen.getAllByText(/^(03\/09|09\/03) /)).toHaveLength(1);
  });

  it('gives the total its own line under the chart', () => {
    chart([1024, 1024]);

    expect(screen.getByText('vpnBandwidth.throughTunnel')).toBeTruthy();
  });

  it('names each of the three ways the bytes went', () => {
    chart([1024]);

    expect(screen.getByText('vpnBandwidth.inTunnel')).toBeTruthy();
    expect(screen.getByText('vpnBandwidth.outsideTunnel')).toBeTruthy();
    expect(screen.getByText('vpnBandwidth.otherClient')).toBeTruthy();
  });
});
