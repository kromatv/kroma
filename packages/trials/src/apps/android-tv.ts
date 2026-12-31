import type { RemoteKey, Television, Versions } from './app';
import { AndroidDevice } from './adb';
import { InstalledApp } from './installed-app';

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
export class AndroidTv extends InstalledApp implements Television {
  readonly name = 'Android TV';
  private readonly device = new AndroidDevice();

  constructor(
    versions: Versions,
    private readonly port: number,
  ) {
    super(versions);
  }

  async reopen(): Promise<void> {
    this.device.close();
    this.device.launch('LEANBACK_LAUNCHER');
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    for (const key of keys) {
      this.device.shell('input', 'keyevent', KEYS[key]);
    }
  }

  async picture(file: string): Promise<void> {
    this.device.picture(file);
  }

  async trouble(): Promise<string[]> {
    return this.device.trouble();
  }

  async close(): Promise<void> {
    this.device.close();
  }

  protected async openNew(apk: string): Promise<void> {
    this.device.install(apk);
    this.device.bringBack(this.port);
    this.device.launch('LEANBACK_LAUNCHER');
  }

  protected async openOver(apk: string): Promise<void> {
    this.device.replace(apk);
    this.device.launch('LEANBACK_LAUNCHER');
  }
}
