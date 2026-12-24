import type { SessionStorage } from '@kromatv/client';
import { describe, expect, it } from 'vitest';
import { mapStore } from '#ui/map-store.fixture';
import { readThemeMuted as readMuted, writeThemeMuted as writeMuted } from './theme-audio';

const no = () => {
  throw new Error('this device has no store');
};

function refusing(): SessionStorage {
  return { getItem: no, setItem: no, removeItem: no };
}

describe('the theme mute preference', () => {
  it('round-trips through the device store', () => {
    const backend = mapStore();
    writeMuted(true, backend);
    expect(readMuted(backend)).toBe(true);
    writeMuted(false, backend);
    expect(readMuted(backend)).toBe(false);
  });

  it('reads as unmuted on a device whose store refuses', () => {
    const backend = refusing();
    expect(readMuted(backend)).toBe(false);
  });

  it('honours the choice for the session even when it cannot be persisted', () => {
    const backend = refusing();
    expect(() => writeMuted(true, backend)).not.toThrow();
  });
});
