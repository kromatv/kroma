import type { RemoteKey, Television, Versions } from './app';
import { androidDevice } from './adb';

const KEYS: Record<RemoteKey, string> = {
  Up: 'KEYCODE_DPAD_UP',
  Down: 'KEYCODE_DPAD_DOWN',
  Left: 'KEYCODE_DPAD_LEFT',
  Right: 'KEYCODE_DPAD_RIGHT',
  Enter: 'KEYCODE_DPAD_CENTER',
  Back: 'KEYCODE_BACK',
  PlayPause: 'KEYCODE_MEDIA_PLAY_PAUSE',
};

/** The Android TV app, on the device plugged in, for a server on `port` of this computer. */
export function androidTv({ now, released }: Versions, port: number): Television {
  const device = androidDevice();
  const openNew = (apk: string) => {
    device.install(apk);
    device.bringBack(port);
    device.launch('LEANBACK_LAUNCHER');
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    openNew(older);
    await useIt();
    device.replace(now);
    device.launch('LEANBACK_LAUNCHER');
  };
  return {
    name: 'Android TV',
    open: async () => openNew(now),
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    reopen: async () => {
      device.close();
      device.launch('LEANBACK_LAUNCHER');
    },
    press: async (...keys) => {
      for (const key of keys) {
        device.shell('input', 'keyevent', KEYS[key]);
      }
    },
    picture: async (file) => device.picture(file),
    trouble: async () => device.trouble(),
    close: async () => device.close(),
  };
}
