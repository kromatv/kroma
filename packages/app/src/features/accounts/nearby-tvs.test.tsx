// @vitest-environment jsdom

import { HandoffHandle } from '@kromatv/client/handoff';
import type { DiscoveredTv, GrantResult, LanDiscoveryBridge } from '@kromatv/core';
import { useNearbyTvs } from '@kromatv/core/react';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { NearbyTvs } from './nearby-tvs.component';

const found = vi.hoisted(() => ({
  devices: new Array<DiscoveredTv>(),
  connect: vi.fn<(device: DiscoveredTv, check?: string) => Promise<GrantResult>>(),
}));

vi.mock('@kromatv/core/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core/react')>()),
  useNearbyTvs: vi.fn(() => ({ devices: found.devices, connecting: null, connect: found.connect })),
}));

const SALON: DiscoveredTv = {
  handle: HandoffHandle.parse('h-salon'),
  name: 'Salon',
  platform: 'tvOS',
  check: 'K7QMR',
  confirmRequired: false,
  via: 'server',
};

const UNPLACED: DiscoveredTv = {
  ...SALON,
  handle: HandoffHandle.parse('h-tizen'),
  name: 'Chambre',
  confirmRequired: true,
};

const LAN: LanDiscoveryBridge = { browse: vi.fn() };

const feedback = vi.fn();

const PHONE: AppPlatform = testPlatform({ imageUrl: () => null, lan: LAN, feedback });

function English({ children }: Readonly<{ children?: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

const input = createInputTestHost({ wrapper: English });

beforeEach(() => {
  found.devices = [];
  found.connect.mockResolvedValue('granted');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function show(devices: DiscoveredTv[] = []) {
  found.devices = devices;
  input.render(
    <AppPlatformContext value={PHONE}>
      <NearbyTvs />
    </AppPlatformContext>,
  );
  input.clearPressGuard();
}

describe('NearbyTvs', () => {
  it('looks with the shell client and its own browser', () => {
    show();

    expect(useNearbyTvs).toHaveBeenCalledWith({ client: null, lan: LAN });
  });

  it('says it is looking while no television has answered', () => {
    show();

    expect(screen.getByText('Looking for TVs…')).toBeTruthy();
    expect(screen.queryByText('No TV is waiting')).toBeNull();
  });

  it('says no television is waiting once the looking has settled', () => {
    vi.useFakeTimers();
    show();

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.getByText('No TV is waiting')).toBeTruthy();
    expect(screen.queryByText('Looking for TVs…')).toBeNull();
  });

  it('lists the televisions it found and says it is still looking under them', () => {
    show([SALON, UNPLACED]);

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText('Chambre')).toBeTruthy();
    expect(screen.getByText('Looking for TVs…')).toBeTruthy();
  });

  it('asks for the code of a television the server could not place', () => {
    show([UNPLACED]);

    fireEvent.click(screen.getByText('Chambre'));

    expect(screen.getByText('Type the code Chambre is showing')).toBeTruthy();
    expect(screen.queryByText('Looking for TVs…')).toBeNull();
  });

  it('answers a settled grant with the shell touch', async () => {
    show([SALON]);

    fireEvent.click(screen.getByText('Salon'));

    await waitFor(() => expect(feedback).toHaveBeenCalledWith('granted'));
  });
});
