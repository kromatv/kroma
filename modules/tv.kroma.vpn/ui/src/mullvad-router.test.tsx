// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MullvadRouterButton } from './mullvad-router.component';
import { isHeld, open, press } from './stage.fixture';

const ROUTE = 'POST /vpn/mullvad/router';
const onRouted = vi.fn();

const button = (country = 'se') => (
  <MullvadRouterButton place={{ country, city: null, ownedOnly: true }} onRouted={onRouted} />
);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('keeping a place for the network rules', () => {
  it('waits for a country', async () => {
    await open(button(''));

    expect(isHeld('vpn.mullvadAddToRouter')).toBe(true);
  });

  it('says how many places a full router holds', async () => {
    await open(button(), {}, { refusals: { [ROUTE]: { code: 'routerFull', max: 4 } } });

    await press('vpn.mullvadAddToRouter');

    expect(screen.getByText('vpn.routerFull {"count":4}')).toBeTruthy();
    expect(onRouted).not.toHaveBeenCalled();
  });

  it.each([
    ['noRelay', 'vpn.mullvadNoOtherRelay'],
    ['throttled', 'vpn.mullvadThrottled'],
  ])('says why when the code is %s', async (code, text) => {
    await open(button(), {}, { refusals: { [ROUTE]: { code } } });

    await press('vpn.mullvadAddToRouter');

    expect(screen.getByText(text)).toBeTruthy();
  });

  it('shows what the server said for any other failure', async () => {
    await open(button(), { [ROUTE]: new Error('the module is down') });

    await press('vpn.mullvadAddToRouter');

    expect(screen.getByText('the module is down')).toBeTruthy();
    expect(isHeld('vpn.mullvadAddToRouter')).toBe(false);
  });

  it('calls Mullvad unavailable when the server says nothing', async () => {
    await open(button());

    await press('vpn.mullvadAddToRouter');

    expect(screen.getByText('vpn.mullvadUnavailable')).toBeTruthy();
  });
});
