import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../../react-native.config.ts';

const phone = vi.hoisted(() => ({ OS: 'ios', requireNativeView: vi.fn(() => 'a view') }));

vi.mock('react-native', () => ({ Platform: phone }));
vi.mock('expo', () => ({ requireNativeView: phone.requireNativeView }));

const load = async () => {
  vi.resetModules();
  return import('./room-call.ts');
};

const PACKAGE = 'android/src/main/java/expo/modules/roomcall/CallEnginePackage.kt';

beforeEach(() => {
  phone.requireNativeView.mockClear();
});

describe('CutFace', () => {
  it('is the view of this module on Android', async () => {
    phone.OS = 'android';

    expect((await load()).CutFace).toBe('a view');
    expect(phone.requireNativeView).toHaveBeenCalledWith('RoomCall');
  });

  it('is nothing elsewhere, where the library draws a face that can be cut', async () => {
    phone.OS = 'ios';

    expect((await load()).CutFace).toBeNull();
    expect(phone.requireNativeView).not.toHaveBeenCalled();
  });
});

describe('the call engine on Android', () => {
  it('is linked through the package that loads it with the first call', () => {
    const { packageInstance } =
      config.dependencies['@livekit/react-native-webrtc'].platforms.android;
    const source = readFileSync(new URL(PACKAGE, import.meta.url), 'utf8');

    const [, name] = /^package (\S+)/m.exec(source) ?? [];
    expect(packageInstance).toBe(`new ${name}.CallEnginePackage()`);
    expect(source).toContain('class CallEnginePackage');
  });
});
