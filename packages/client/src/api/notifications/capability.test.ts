import { describe, expect, it, vi } from 'vitest';
import { fakeClient } from '../../kroma-client.fixture';
import {
  disablePush,
  enablePush,
  type PushCapability,
  type PushSealing,
  registerPush,
  sealPush,
} from './capability';
import type { SealAnswer, SubscribeBody } from './schemas';

const SUBSCRIPTION: SubscribeBody = { transport: 'webpush', endpoint: 'https://push/x' };

const capability = (parts: Partial<PushCapability> = {}): PushCapability => ({
  blocker: async () => null,
  subscribe: async () => SUBSCRIPTION,
  endpoint: async () => SUBSCRIPTION.endpoint,
  unsubscribe: async () => undefined,
  ...parts,
});

const enabling = (parts: Partial<PushCapability> = {}) => {
  const registered = vi.fn(async () => ({}));
  const client = fakeClient({
    notifications: {
      push: {
        key: async () => ({ publicKey: 'vapid', subscribed: false }),
        subscribe: registered,
      },
    },
  });
  return { client, registered, capability: capability(parts) };
};

describe('turning push on', () => {
  it('asks the device to subscribe against the key the server minted', async () => {
    const subscribe = vi.fn(async () => SUBSCRIPTION);
    const { client, capability: pushCapability } = enabling({ subscribe });

    await enablePush(pushCapability, client);

    expect(subscribe).toHaveBeenCalledWith({ applicationServerKey: 'vapid' });
  });

  it('registers with the server whatever the device subscription turned out to be', async () => {
    const { client, registered, capability: pushCapability } = enabling();

    await enablePush(pushCapability, client);

    expect(registered).toHaveBeenCalledWith(SUBSCRIPTION);
  });

  it('names the blocker rather than prompting a device that cannot receive push', async () => {
    const key = vi.fn();
    const client = fakeClient({ notifications: { push: { key } } });

    await expect(enablePush(capability({ blocker: async () => 'denied' }), client)).rejects.toThrow(
      'denied',
    );
    expect(key).not.toHaveBeenCalled();
  });
});

const SEALED: SealAnswer = { sealAnswer: 'answer' };
const HERE = { server: 'http://kroma.test', endpoint: SUBSCRIPTION.endpoint };

function sealingDevice(parts: Partial<PushSealing> = {}) {
  const accept = vi.fn(async () => undefined);
  const sealing: PushSealing = {
    offer: async () => ({ sealOffer: 'offer', accept }),
    covers: async () => false,
    ...parts,
  };
  return { accept, sealing };
}

function sealingServer(answer: SealAnswer = SEALED) {
  const subscribe = vi.fn(async () => answer);
  const seal = vi.fn(async () => answer);
  const client = fakeClient({ notifications: { push: { subscribe, seal } } });
  return { client, subscribe, seal };
}

const storageFull = async () => {
  throw new Error('storage is full');
};

describe('registering a device that can open sealed pushes', () => {
  it('sends its half of the key and keeps what the answer leads to', async () => {
    const { client, subscribe } = sealingServer();
    const { accept, sealing } = sealingDevice();

    await registerPush(SUBSCRIPTION, { client, sealing });

    expect(subscribe).toHaveBeenCalledWith({ ...SUBSCRIPTION, sealOffer: 'offer' });
    expect(accept).toHaveBeenCalledWith('answer', HERE);
  });

  it('is registered all the same by a server that seals nothing', async () => {
    const { client, seal } = sealingServer({});
    const { accept, sealing } = sealingDevice();

    await registerPush(SUBSCRIPTION, { client, sealing });

    expect(accept).not.toHaveBeenCalled();
    expect(seal).not.toHaveBeenCalled();
  });

  it('is registered without a key when it cannot make one', async () => {
    const { client, subscribe } = sealingServer({});
    const { sealing } = sealingDevice({ offer: storageFull });

    await registerPush(SUBSCRIPTION, { client, sealing });

    expect(subscribe).toHaveBeenCalledExactlyOnceWith(SUBSCRIPTION);
  });

  it('gives up the key it could not keep, rather than get pushes it cannot read', async () => {
    const { client, seal } = sealingServer();
    const { sealing } = sealingDevice({
      offer: async () => ({ sealOffer: 'offer', accept: storageFull }),
    });

    await registerPush(SUBSCRIPTION, { client, sealing });

    expect(seal).toHaveBeenCalledExactlyOnceWith({ endpoint: SUBSCRIPTION.endpoint });
  });
});

describe('sealing a device that registered before it could', () => {
  it('agrees on a key for the endpoint it has', async () => {
    const { client, seal, subscribe } = sealingServer();
    const { accept, sealing } = sealingDevice();

    await sealPush(capability({ sealing }), client);

    expect(seal).toHaveBeenLastCalledWith({
      endpoint: SUBSCRIPTION.endpoint,
      sealOffer: 'offer',
    });
    expect(accept).toHaveBeenCalledWith('answer', HERE);
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('gives up a key it could not keep', async () => {
    const { client, seal } = sealingServer();
    const { sealing } = sealingDevice({
      offer: async () => ({ sealOffer: 'offer', accept: storageFull }),
    });

    await sealPush(capability({ sealing }), client);

    expect(seal).toHaveBeenLastCalledWith({ endpoint: SUBSCRIPTION.endpoint });
  });

  it('makes no key for a server that refuses the registration', async () => {
    const { client, seal } = sealingServer();
    const { sealing } = sealingDevice();
    const offer = vi.spyOn(sealing, 'offer');
    seal.mockRejectedValueOnce(new Error('not found'));

    await expect(sealPush(capability({ sealing }), client)).rejects.toThrow('not found');

    expect(offer).not.toHaveBeenCalled();
  });

  it('keeps nothing when the server has no answer', async () => {
    const { client } = sealingServer({});
    const { accept, sealing } = sealingDevice();

    await sealPush(capability({ sealing }), client);

    expect(accept).not.toHaveBeenCalled();
  });

  it.each([
    ['is sealed already', { sealing: sealingDevice({ covers: async () => true }).sealing }],
    ['is not registered', { sealing: sealingDevice().sealing, endpoint: async () => null }],
    ['opens no sealed push', {}],
  ])('asks the server nothing for a device that %s', async (_, parts) => {
    const { client, seal } = sealingServer();

    await sealPush(capability(parts), client);

    expect(seal).not.toHaveBeenCalled();
  });
});

describe('turning push off', () => {
  it('silences the device first, then drops the endpoint server-side', async () => {
    const order: string[] = [];
    const client = fakeClient({
      notifications: {
        push: {
          unsubscribe: async () => {
            order.push('server');
          },
        },
      },
    });

    await disablePush(
      capability({
        unsubscribe: async () => {
          order.push('device');
        },
      }),
      client,
    );

    expect(order).toEqual(['device', 'server']);
  });

  it('tells the server nothing when the device held no subscription', async () => {
    const unsubscribe = vi.fn();
    const client = fakeClient({ notifications: { push: { unsubscribe } } });

    await disablePush(capability({ endpoint: async () => null }), client);

    expect(unsubscribe).not.toHaveBeenCalled();
  });
});
