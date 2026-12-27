import { afterEach, describe, expect, it, vi } from 'vitest';

const PHONE = 1;
const DESKTOP = 3;

afterEach(() => {
  vi.resetModules();
});

describe('how large the app draws itself', () => {
  it.each([
    { what: 'undoes the shrinking of a Mac', os: 'ios', deviceType: DESKTOP, zoom: 1 / 0.77 },
    { what: 'is plain on an iPhone', os: 'ios', deviceType: PHONE, zoom: 1 },
    { what: 'is plain on an Android desktop', os: 'android', deviceType: DESKTOP, zoom: 1 },
  ])('$what', async ({ os, deviceType, zoom }) => {
    vi.doMock('expo-device', () => ({ deviceType, DeviceType: { DESKTOP } }));
    vi.doMock('react-native', () => ({ Platform: { OS: os } }));

    const { APP_ZOOM } = await import('./app-zoom');

    expect(APP_ZOOM).toBe(zoom);
  });
});
