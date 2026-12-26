import { describe, expect, it, vi } from 'vitest';
import { withExpoNetwork } from './expo-network.fixture';
import { PHONE_NETWORK } from './network-change';

describe('the network of this phone', () => {
  it('says when it changes, until nobody listens', () => {
    const heard = vi.fn();
    const remove = vi.fn();
    const addNetworkStateListener = vi.fn((_tell: () => void) => ({ remove }));
    withExpoNetwork({ addNetworkStateListener });

    const stop = PHONE_NETWORK.onNetworkChange?.(heard);
    addNetworkStateListener.mock.calls[0]?.[0]();
    stop?.();

    expect(heard).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('never changes on a build without the native module', () => {
    expect(PHONE_NETWORK.onNetworkChange?.(vi.fn())()).toBeUndefined();
  });
});
