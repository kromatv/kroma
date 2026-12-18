import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HealthRoute } from './phone-reach';

interface NetState {
  isConnected: boolean | null;
}

interface Phone {
  state: NetState | Error;
  network: (state: NetState) => void;
  app: (state: string) => void;
  removed: () => void;
}

const phone: Phone = vi.hoisted(() => ({
  state: { isConnected: true },
  network: (_state: NetState): void => undefined,
  app: (_state: string): void => undefined,
  removed: vi.fn(),
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: async () => {
    if (phone.state instanceof Error) {
      throw phone.state;
    }
    return phone.state;
  },
  addNetworkStateListener: (listener: (state: NetState) => void) => {
    phone.network = listener;
    return { remove: phone.removed };
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      phone.app = listener;
      return { remove: phone.removed };
    },
  },
}));

const { phoneReach } = await import('./phone-reach');

const health = vi.fn(async (_opts: { signal: AbortSignal }) => ({}));
const client: HealthRoute = { media: { health } };

afterEach(() => {
  phone.state = { isConnected: true };
  vi.mocked(phone.removed).mockClear();
});

describe('a phone watching its server', () => {
  it('probes the server on its health route, with the probe signal', async () => {
    const signal = new AbortController().signal;

    await phoneReach(client).probe(signal);

    expect(health).toHaveBeenCalledWith({ signal });
  });

  it.each([
    [{ isConnected: true }, true],
    [{ isConnected: false }, false],
    [{ isConnected: null }, true],
    [new Error('no module'), true],
  ])('reads %o as connected: %s', async (state, connected) => {
    phone.state = state;

    expect(await phoneReach(client).connected()).toBe(connected);
  });

  it('hears the radio change, an unknown state counting as connected', () => {
    const heard: boolean[] = [];
    const stop = phoneReach(client).onNetwork((connected) => heard.push(connected));

    phone.network({ isConnected: false });
    phone.network({ isConnected: null });
    stop();

    expect(heard).toEqual([false, true]);
    expect(phone.removed).toHaveBeenCalledOnce();
  });

  it('hears the app come back to the foreground and nothing else', () => {
    const back = vi.fn();
    const stop = phoneReach(client).onForeground(back);

    phone.app('background');
    phone.app('active');
    stop();

    expect(back).toHaveBeenCalledOnce();
    expect(phone.removed).toHaveBeenCalledOnce();
  });
});
