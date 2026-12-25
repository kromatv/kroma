// @vitest-environment jsdom

import { type Answers, echoT } from '@kromatv/module-sdk/testing';
import { declared } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VpnBandwidthSection } from './bandwidth-panel.component';
import { mount, open, options, pick, press, select, settle } from './stage.fixture';
import { bandwidthView, kilobytes } from './vpn.fixture';

const DAY = 'GET /vpn/bandwidth?range=24h';
const MOVED = bandwidthView({
  series: { sealedDown: [1024], sealedUp: [2048] },
  totals: { sealedDownBytes: 1024, sealedUpBytes: 2048 },
});

const section = (answers: Answers) => open(<VpnBandwidthSection />, answers);

const tunnelled = (size: number) => echoT('vpnBandwidth.throughTunnel', { total: kilobytes(size) });

afterEach(cleanup);

describe('the tunnel bandwidth section', () => {
  it('lets its two pickers wrap under the title instead of running off a phone', async () => {
    await section({ [DAY]: null });

    const [direction, period] = screen.getAllByRole('combobox');
    const holder = direction?.parentElement;

    expect(period?.parentElement).toBe(holder);
    expect(holder && declared(holder, 'flex-wrap')).toBe('wrap');
  });

  it('claims nothing about the traffic before the first answer', () => {
    mount(<VpnBandwidthSection />, { [DAY]: null });

    expect(screen.queryByText('vpnBandwidth.noEngine')).toBeNull();
    expect(screen.queryByText('vpnBandwidth.empty')).toBeNull();
  });

  it('says no download module is there to answer', async () => {
    await section({ [DAY]: null });

    expect(screen.getByText('vpnBandwidth.noEngine')).toBeTruthy();
  });

  it('says a window with no bucket is empty', async () => {
    await section({ [DAY]: bandwidthView() });

    expect(screen.getByText('vpnBandwidth.empty')).toBeTruthy();
  });

  it('asks again from the retry button', async () => {
    const host = await section({ [DAY]: new Error('down') });

    await press('error.retry');

    expect(host.requests).toHaveLength(2);
  });

  it('shows the seal and what came in through the tunnel', async () => {
    await section({ [DAY]: MOVED });

    expect(screen.getByText('vpnBandwidth.sealed')).toBeTruthy();
    expect(screen.getByText(tunnelled(1))).toBeTruthy();
  });

  it('keeps the chart when a later reading fails', async () => {
    const answers: Record<string, unknown> = { [DAY]: MOVED };
    const host = await section(answers);
    answers[DAY] = new Error('down');

    window.dispatchEvent(new Event('visibilitychange'));
    await settle();

    expect(host.requests).toHaveLength(2);
    expect(screen.getByText(tunnelled(1))).toBeTruthy();
  });

  it('shows what went out once that way is picked', async () => {
    await section({ [DAY]: MOVED });

    await pick('vpnBandwidth.direction', 'vpnBandwidth.up');

    expect(screen.getByText(tunnelled(2))).toBeTruthy();
  });

  it('reads the window it is asked for', async () => {
    const host = await section({ [DAY]: MOVED, 'GET /vpn/bandwidth?range=1y': null });

    await pick('vpnBandwidth.window', 'admin.range1y');

    expect(host.requests.at(-1)?.route).toBe('GET /vpn/bandwidth?range=1y');
    expect(select('vpnBandwidth.window').textContent).toContain('admin.range1y');
  });

  it('offers every window the server keeps', async () => {
    await section({ [DAY]: null });

    expect(await options('vpnBandwidth.window')).toEqual([
      'admin.range12h',
      'admin.range24h',
      'admin.range7d',
      'admin.range30d',
      'admin.range90d',
      'admin.range1y',
      'admin.rangeAll',
    ]);
  });
});
