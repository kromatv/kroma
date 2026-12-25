// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { mapStore } from '#ui/map-store.fixture';
import { deviceStore } from './device-store';

describe('deviceStore', () => {
  it('keeps simultaneous root stores independent', () => {
    const first = mapStore();
    const second = mapStore();
    deviceStore(first)?.setItem('quality', 'high');
    expect(deviceStore(first)?.getItem('quality')).toBe('high');
    expect(deviceStore(second)?.getItem('quality')).toBeNull();
  });

  it('answers with the installed store, whatever the platform has', () => {
    const store = mapStore();

    expect(deviceStore(store)).toBe(store);
  });

  it('falls back to the platform store when nothing is installed', () => {
    expect(deviceStore()).toBe(globalThis.localStorage);
  });

  it('is null where the platform has no store either', () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });

    const answer = deviceStore();

    if (had) {
      Object.defineProperty(globalThis, 'localStorage', had);
    }
    expect(answer).toBeNull();
  });

  it('is null when reading the platform store throws, as a sandbox makes it', () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });

    const answer = deviceStore();

    if (had) {
      Object.defineProperty(globalThis, 'localStorage', had);
    }
    expect(answer).toBeNull();
  });
});
