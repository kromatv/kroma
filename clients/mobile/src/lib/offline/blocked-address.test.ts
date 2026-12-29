// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => {
  const network: { type?: string } = { type: 'WIFI' };
  return network;
});

vi.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', CELLULAR: 'CELLULAR' },
  useNetworkState: () => ({ type: phone.type }),
}));

const { useMayBeBlocked } = await import('./blocked-address.hook');

const mayBeBlocked = (address: string) => renderHook(useMayBeBlocked).result.current(address);

beforeEach(() => {
  phone.type = 'WIFI';
});

describe('a server that does not answer', () => {
  it.each(['https://max.kroma.direct', 'films.example.com', 'films.example.com:8443/', '8.8.8.8'])(
    'may be blocked by the Wi-Fi at %s',
    (address) => {
      expect(mayBeBlocked(address)).toBe(true);
    },
  );

  it.each(['http://192.168.1.50:4040', '192.168.1.50:4040', 'attic.local', 'http://nas:4040', ''])(
    'is not blocked at the home address "%s"',
    (address) => {
      expect(mayBeBlocked(address)).toBe(false);
    },
  );

  it.each(['CELLULAR', undefined])('is not blocked by a Wi-Fi on a network of type %s', (type) => {
    phone.type = type;

    expect(mayBeBlocked('https://max.kroma.direct')).toBe(false);
  });
});
