import { APP } from './adb';
import { AndroidApp } from './android-app';
import type { RemoteKey, Television, Versions } from './app';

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
export class AndroidTv extends AndroidApp implements Television {
  readonly name = 'Android TV';
  private readonly port: number;

  constructor(versions: Versions, port: number) {
    super(versions, 'LEANBACK_LAUNCHER');
    this.port = port;
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    this.agreeToWhatAndroidAsks();
    for (const key of keys) {
      this.device.shell('input', 'keyevent', KEYS[key]);
    }
  }

  protected async prepare(): Promise<void> {
    this.device.bringBack(this.port);
  }

  private agreeToWhatAndroidAsks(): void {
    const front = this.device.shell('dumpsys window | grep mCurrentFocus || true');
    if (front.includes('/') && !front.includes(APP)) {
      this.device.shell('input', 'keyevent', KEYS.Enter);
    }
  }
}
