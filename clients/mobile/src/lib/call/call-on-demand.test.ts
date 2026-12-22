import Module from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callOnDemand } from '#mobile/lib/call/call-on-demand';

const PHONE_CALL = '#mobile/lib/call/phone-call-media';
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

const realLoad: unknown = Reflect.get(Module, '_load');
const phoneCallMedia = { allowed: vi.fn(), microphone: vi.fn(), camera: vi.fn(), connect: vi.fn() };
const load = vi.fn((request: string) => {
  if (request !== PHONE_CALL) {
    throw new Error(`${request} was not expected`);
  }
  return { phoneCallMedia };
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
    phoneCallMedia.allowed.mockResolvedValue(true);

    expect(await callOnDemand.allowed?.('microphone')).toBe(true);
    expect(phoneCallMedia.allowed).toHaveBeenCalledWith('microphone');
  });

  it('opens the microphone of the phone', async () => {
    phoneCallMedia.microphone.mockResolvedValue('settings');

    const lost = vi.fn();

    expect(await callOnDemand.microphone(lost)).toBe('settings');
    expect(phoneCallMedia.microphone).toHaveBeenCalledWith(lost);
  });

  it('opens the camera of the phone', async () => {
    phoneCallMedia.camera.mockResolvedValue('missing');
    const lost = vi.fn();

    expect(await callOnDemand.camera?.(lost)).toBe('missing');
    expect(phoneCallMedia.camera).toHaveBeenCalledWith(lost);
  });

  it('opens a connection through the servers the room was given', () => {
    const connection = { close: vi.fn() };
    phoneCallMedia.connect.mockReturnValue(connection);

    expect(callOnDemand.connect(SERVERS)).toBe(connection);
    expect(phoneCallMedia.connect).toHaveBeenCalledWith(SERVERS);
  });
});
