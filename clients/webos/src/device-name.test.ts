import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveWebOsDeviceName } from './device-name';

const KEY = 'com.webos.service.properties.deviceName';

interface Bridge {
  onservicecallback: ((message: string) => void) | null;
  call(uri: string, payload: string): void;
}

function bus(message: string | null, opts: { throwOnCall?: boolean } = {}) {
  const calls: { uri: string; payload: string }[] = [];
  class StubBridge implements Bridge {
    onservicecallback: ((message: string) => void) | null = null;
    call(uri: string, payload: string) {
      calls.push({ uri, payload });
      if (opts.throwOnCall) {
        throw new Error('no such service');
      }
      if (message !== null) {
        this.onservicecallback?.(message);
      }
    }
  }
  Object.assign(globalThis, { PalmServiceBridge: StubBridge });
  return calls;
}

function withDeviceInfo(info: unknown) {
  Object.assign(globalThis, { webOS: { deviceInfo: (cb: (i: unknown) => void) => cb(info) } });
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'PalmServiceBridge');
  Reflect.deleteProperty(globalThis, 'webOS');
});

describe('the preferences service', () => {
  it('reads the name out of the documented reply', () => {
    bus(JSON.stringify({ returnValue: true, values: [{ [KEY]: 'Salon' }] }));
    expect(resolveWebOsDeviceName().get()).toBe('Salon');
  });

  // Older firmware answers without the `values` array.
  it('reads the flat shape the bus also answers with', () => {
    bus(JSON.stringify({ [KEY]: 'Chambre' }));
    expect(resolveWebOsDeviceName().get()).toBe('Chambre');
  });

  it('walks past rows that are not the one it asked for', () => {
    bus(JSON.stringify({ values: [{ other: 'x' }, { [KEY]: 'Cuisine' }] }));
    expect(resolveWebOsDeviceName().get()).toBe('Cuisine');
  });

  it('asks for exactly one key, as an array, which is what the service documents', () => {
    const calls = bus(JSON.stringify({ values: [{ [KEY]: 'Salon' }] }));
    resolveWebOsDeviceName();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.uri).toContain('com.webos.service.preferences');
    expect(JSON.parse(calls[0]?.payload ?? '[]')).toEqual([{ key: KEY }]);
  });
});

describe('a bus with nothing to say', () => {
  it.each([
    ['not JSON at all', 'not json'],
    ['JSON of the wrong shape', JSON.stringify({ values: [{ other: 'x' }] })],
    ['a reply with no rows', JSON.stringify({ values: [] })],
    ['a number where an object was expected', JSON.stringify(42)],
  ])('answers nothing for %s, without throwing', (_label, message) => {
    bus(message);
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });

  it('refuses a reply longer than any answer to a one-key query', () => {
    bus(JSON.stringify({ values: [{ [KEY]: 'x'.repeat(9000) }] }));
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });

  it('survives a bridge whose call throws', () => {
    bus(null, { throwOnCall: true });
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });

  it('waits rather than answering, when the bus simply never replies', () => {
    bus(null);
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });
});

describe('without a bus at all', () => {
  it('falls back to the model, which still beats the word "webOS"', () => {
    withDeviceInfo({ modelName: 'OLED55C1' });
    expect(resolveWebOsDeviceName().get()).toBe('OLED55C1');
  });

  it('ignores device info of the wrong shape', () => {
    withDeviceInfo({ notModelName: 'OLED55C1' });
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });

  it('costs nothing in a browser, where none of this exists', () => {
    expect(resolveWebOsDeviceName().get()).toBeNull();
  });

  it('is not consulted when the preferences service answered', () => {
    const deviceInfo = vi.fn();
    bus(JSON.stringify({ values: [{ [KEY]: 'Salon' }] }));
    Object.assign(globalThis, { webOS: { deviceInfo } });
    expect(resolveWebOsDeviceName().get()).toBe('Salon');
    expect(deviceInfo).not.toHaveBeenCalled();
  });
});
