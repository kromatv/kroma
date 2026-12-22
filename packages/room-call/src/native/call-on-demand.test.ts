import Module from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callOnDemand } from './call-on-demand';

const NATIVE_CALL = './native-call-media';
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

const realLoad: unknown = Reflect.get(Module, '_load');
const nativeCallMedia = {
  allowed: vi.fn(),
  microphone: vi.fn(),
  camera: vi.fn(),
  connect: vi.fn(),
};
const load = vi.fn((request: string) => {
  if (request !== NATIVE_CALL) {
    throw new Error(`${request} was not expected`);
  }
  return { nativeCallMedia };
});

beforeEach(() => {
  Reflect.set(Module, '_load', load);
});

afterEach(() => {
  Reflect.set(Module, '_load', realLoad);
});

describe('callOnDemand', () => {
  it('leaves the sound of a call unloaded until something needs it', () => {
    expect(callOnDemand.connect).toBeTypeOf('function');
    expect(load).not.toHaveBeenCalled();
  });

  it('says whether the phone opens a device with no question', async () => {
    nativeCallMedia.allowed.mockResolvedValue(true);

    expect(await callOnDemand.allowed?.('microphone')).toBe(true);
    expect(nativeCallMedia.allowed).toHaveBeenCalledWith('microphone');
  });

  it('opens the microphone of the phone', async () => {
    nativeCallMedia.microphone.mockResolvedValue('settings');

    const lost = vi.fn();

    expect(await callOnDemand.microphone(lost)).toBe('settings');
    expect(nativeCallMedia.microphone).toHaveBeenCalledWith(lost);
  });

  it('opens the camera of the phone', async () => {
    nativeCallMedia.camera.mockResolvedValue('missing');
    const lost = vi.fn();

    expect(await callOnDemand.camera?.(lost)).toBe('missing');
    expect(nativeCallMedia.camera).toHaveBeenCalledWith(lost);
  });

  it('opens a connection through the servers the room was given', () => {
    const connection = { close: vi.fn() };
    nativeCallMedia.connect.mockReturnValue(connection);

    expect(callOnDemand.connect(SERVERS)).toBe(connection);
    expect(nativeCallMedia.connect).toHaveBeenCalledWith(SERVERS);
  });
});
