// @vitest-environment jsdom

import { moduleHost } from '@kromatv/module-sdk/testing';
import { createInputTestHost, declared } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VpnBandwidthSection } from './bandwidth-panel.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

describe('the tunnel bandwidth section', () => {
  it('lets its two pickers wrap under the title instead of running off a phone', async () => {
    const host = moduleHost({ 'GET /vpn/bandwidth?range=24h': null });
    inputHost.render(<VpnBandwidthSection />, { wrapper: host.wrapper });

    const [direction, period] = await screen.findAllByRole('combobox');
    const holder = direction?.parentElement;

    expect(period?.parentElement).toBe(holder);
    expect(holder && declared(holder, 'flex-wrap')).toBe('wrap');
  });
});
