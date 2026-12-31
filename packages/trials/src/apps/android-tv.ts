import type { RemoteKey, Television } from './app';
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

/** The Android TV app at `apk`, on the device plugged in, for a server on `port` of this computer. */
export function androidTv(apk: string, port: number): Television {
  const device = androidDevice();
  return {
    name: 'Android TV',
    open: async () => {
      device.install(apk);
      device.bringBack(port);
      device.launch('LEANBACK_LAUNCHER');
    },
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
