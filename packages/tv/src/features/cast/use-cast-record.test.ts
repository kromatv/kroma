// @vitest-environment jsdom
import type { LanDiscoveryBridge } from '@kromatv/core';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCastRecord } from '#tv/features/cast/use-cast-record.hook';
import { createDeviceIdentity } from '#tv/shared/device/device-identity';

const deviceId = createDeviceIdentity();
const SALON = { castable: true, deviceId, name: 'Salon', platform: 'tizen' };

afterEach(cleanup);

describe('useCastRecord', () => {
  it('says on the link that the television is ready to cast to', () => {
    const publish = vi.fn(() => () => undefined);
    const lan = { publish };

    renderHook(() => useCastRecord({ ...SALON, lan }));

    expect(publish).toHaveBeenCalledExactlyOnceWith({
      name: 'Salon',
      txt: expect.objectContaining({ state: 'ready', platform: 'tizen', receiver: deviceId() }),
    });
  });

  it('takes the record back when casting is switched off', () => {
    const retract = vi.fn();
    const lan = { publish: () => retract };
    const { rerender } = renderHook((castable) => useCastRecord({ ...SALON, castable, lan }), {
      initialProps: true,
    });

    rerender(false);

    expect(retract).toHaveBeenCalledOnce();
  });

  it('publishes nothing while the television cannot be cast to', () => {
    const publish = vi.fn(() => () => undefined);
    const lan = { publish };

    renderHook(() => useCastRecord({ ...SALON, castable: false, lan }));

    expect(publish).not.toHaveBeenCalled();
  });

  it.each<[string, LanDiscoveryBridge | undefined]>([
    ['on a shell with no link', undefined],
    ['on a shell that only browses', {}],
    [
      'on a platform that refuses the record',
      {
        publish: () => {
          throw new Error('no multicast');
        },
      },
    ],
  ])('goes without a record %s', (_, lan) => {
    const mount = () => renderHook(() => useCastRecord({ ...SALON, lan }));

    expect(mount).not.toThrow();
  });
});
