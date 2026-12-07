import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ hasNative: true, canRequest: true }));

const native = vi.hoisted(() => ({
  open: vi.fn(async () => ({ socket: 7, key: 'sha256//tv' })),
  send: vi.fn(async () => undefined),
  receive: vi.fn(async () => 'frame'),
  close: vi.fn(async () => undefined),
  magic: vi.fn(async () => undefined),
  request: vi.fn(async () => ({ status: 200, body: '{}', key: 'sha256//key' })),
}));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => {
    if (!env.hasNative) {
      return null;
    }
    return env.canRequest ? native : { ...native, request: undefined };
  },
}));

async function load() {
  vi.resetModules();
  return import('./index.ts');
}

const SERVICE = 'wss://192.168.1.20:8002/remote';

beforeEach(() => {
  env.hasNative = true;
  env.canRequest = true;
  vi.clearAllMocks();
  native.close.mockResolvedValue(undefined);
});

describe('a build without the native half', () => {
  it('has no reach beyond a page', async () => {
    env.hasNative = false;
    const { lanReach } = await load();

    expect(lanReach()).toBeNull();
  });
});

describe('a conversation with a television', () => {
  it('is opened by the native half, and every call names the socket it gave', async () => {
    const { lanReach } = await load();

    const socket = await lanReach()?.open(SERVICE);
    await socket?.send('hello');
    const frame = await socket?.next(8000);
    socket?.close();

    expect(native.open).toHaveBeenCalledExactlyOnceWith(SERVICE, null);
    expect(socket?.key).toBe('sha256//tv');
    expect(native.send).toHaveBeenCalledExactlyOnceWith(7, 'hello');
    expect(native.receive).toHaveBeenCalledExactlyOnceWith(7, 8000);
    expect(frame).toBe('frame');
    expect(native.close).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('is refused when the television does not answer', async () => {
    native.open.mockRejectedValueOnce(new Error('no answer'));
    const { lanReach } = await load();

    await expect(lanReach()?.open(SERVICE)).rejects.toThrow('no answer');
  });

  it('is held to the key it is given', async () => {
    const { lanReach } = await load();

    await lanReach()?.open(SERVICE, 'sha256//tv');

    expect(native.open).toHaveBeenCalledExactlyOnceWith(SERVICE, 'sha256//tv');
  });

  it('is refused as another key when the television shows one', async () => {
    native.open.mockRejectedValueOnce(
      Object.assign(new Error('The device showed another key'), { code: 'ERR_OTHER_KEY' }),
    );
    const { lanReach } = await load();

    await expect(lanReach()?.open(SERVICE, 'sha256//tv')).rejects.toMatchObject({
      name: 'OtherKey',
    });
  });

  it('carries no key over a plain socket', async () => {
    native.open.mockResolvedValueOnce({ socket: 7, key: '' });
    const { lanReach } = await load();

    const socket = await lanReach()?.open('ws://192.168.1.40:3000');

    expect(socket?.key).toBeUndefined();
  });

  it('closes without a complaint when the socket is already gone', async () => {
    native.close.mockRejectedValue(new Error('gone'));
    const { lanReach } = await load();
    const socket = await lanReach()?.open(SERVICE);

    expect(() => socket?.close()).not.toThrow();
  });
});

describe('the packet', () => {
  it('is sent by the native half', async () => {
    const { lanReach } = await load();

    await lanReach()?.magic('a0:b1:c2:d3:e4:f5');

    expect(native.magic).toHaveBeenCalledExactlyOnceWith('a0:b1:c2:d3:e4:f5');
  });
});

describe('a request to a device on the network', () => {
  const KEY = 'sha256//bptqSjgtTL0C5TvykrBiTr1t9/tLbhkTbcKOO5qGXwc=';
  const CONFIG = 'https://192.168.1.20/api/config';

  it('is made by the native half', async () => {
    const { pinnedRequest } = await load();

    const answer = await pinnedRequest()?.({
      url: 'https://192.168.1.20/api/config',
      method: 'GET',
      withinMs: 3000,
    });

    expect(native.request).toHaveBeenCalledExactlyOnceWith({
      url: 'https://192.168.1.20/api/config',
      method: 'GET',
      withinMs: 3000,
    });
    expect(answer).toEqual({ answer: { status: 200, body: '{}', key: 'sha256//key' } });
  });

  it('ends on another key when the device shows one', async () => {
    native.request.mockRejectedValueOnce(
      Object.assign(new Error('The device showed another key'), { code: 'ERR_OTHER_KEY' }),
    );
    const { pinnedRequest } = await load();

    const outcome = await pinnedRequest()?.({
      url: CONFIG,
      method: 'GET',
      key: KEY,
      withinMs: 3000,
    });

    expect(outcome).toEqual({ failure: 'otherKey' });
  });

  it('ends unreachable on any other refusal', async () => {
    native.request.mockRejectedValueOnce(new Error('Connection refused'));
    const { pinnedRequest } = await load();

    const outcome = await pinnedRequest()?.({ url: CONFIG, method: 'GET', withinMs: 3000 });

    expect(outcome).toEqual({ failure: 'unreachable' });
  });

  it('carries its headers, its body and the key the device must show', async () => {
    const { pinnedRequest } = await load();

    await pinnedRequest()?.({
      url: 'https://192.168.1.20/clip/v2/resource/grouped_light/1',
      method: 'PUT',
      headers: { 'hue-application-key': 'app' },
      body: '{"bri":25}',
      key: KEY,
      withinMs: 3000,
    });

    expect(native.request).toHaveBeenCalledExactlyOnceWith({
      url: 'https://192.168.1.20/clip/v2/resource/grouped_light/1',
      method: 'PUT',
      headers: { 'hue-application-key': 'app' },
      body: '{"bri":25}',
      key: KEY,
      withinMs: 3000,
    });
  });

  it('cannot be made where the native half has no way to make one', async () => {
    env.canRequest = false;
    const { pinnedRequest } = await load();

    expect(pinnedRequest()).toBeNull();
  });

  it('cannot be made by a build without the native half', async () => {
    env.hasNative = false;
    const { pinnedRequest } = await load();

    expect(pinnedRequest()).toBeNull();
  });
});
