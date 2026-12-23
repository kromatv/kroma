// @vitest-environment jsdom
import type { RelayRoute } from '@kromatv/client/network';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LICENSED, mount, press } from './plus.fixture';
import { PlusAddress } from './plus-address.component';
import { PlusSection } from './plus-section.component';

const ADDRESS = 'https://nmdsavnjfdzmkqwya3bx.example.org';

const show = (route: RelayRoute) =>
  mount(<PlusAddress name={null} />, { 'GET /admin/network/relay': route });

const writeText = vi.fn(() => Promise.resolve());

beforeEach(() => {
  writeText.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('PlusAddress', () => {
  it('shows nothing while no relay leads to the server', async () => {
    await show({ state: 'off' });

    expect(screen.queryByText(/admin\./)).toBeNull();
  });

  it('gives the address, to read and to copy, once the relay leads to it', async () => {
    await show({ state: 'connected', address: ADDRESS });
    await screen.findByText(ADDRESS);
    press('common.copy');

    expect(screen.getByText('admin.plusAddressOpen')).toBeTruthy();
    expect(screen.getByText('admin.plusAddressHint')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(ADDRESS);
  });

  it.each<[string, RelayRoute, string[]]>([
    [
      'the relay is being reached',
      { state: 'connecting', address: ADDRESS },
      ['admin.plusAddressConnecting'],
    ],
    [
      'the first certificate is on its way',
      { state: 'unsigned', address: ADDRESS, why: null },
      ['admin.remoteDirectAsking', 'admin.plusAddressSecuring'],
    ],
    [
      'no certificate was issued',
      { state: 'unsigned', address: ADDRESS, why: 'CAA forbids it' },
      ['admin.remoteDirectNoCertificate', 'admin.plusAddressNoCertificate', 'CAA forbids it'],
    ],
    [
      'the relay does not answer',
      { state: 'unreachable', address: ADDRESS, why: 'connection refused' },
      ['admin.plusAddressUnreachable', 'admin.plusAddressUnreachableHint', 'connection refused'],
    ],
    [
      'the relay is full',
      { state: 'refused', address: ADDRESS, why: 'full' },
      ['admin.plusAddressRefused', 'admin.plusAddressFull'],
    ],
    [
      'the relay does not take the licence',
      { state: 'refused', address: ADDRESS, why: 'pass' },
      ['admin.plusAddressRefused', 'admin.plusAddressRefusedHint'],
    ],
  ])('says what is missing, and offers nothing to copy, while %s', async (_, route, said) => {
    await show(route);

    await screen.findByText(ADDRESS);

    expect(said.filter((words) => !screen.queryByText(words))).toEqual([]);
    expect(screen.queryByRole('button', { name: 'common.copy' })).toBeNull();
    expect(screen.queryByText('admin.plusAddressHint')).toBeNull();
  });

  it('stands with the licence on the page', async () => {
    await mount(<PlusSection />, {
      'GET /plus': LICENSED,
      'GET /admin/network/relay': { state: 'connected', address: ADDRESS },
    });

    expect(screen.getByText('admin.plusTraffic')).toBeTruthy();
    expect(await screen.findByText(ADDRESS)).toBeTruthy();
  });
});
