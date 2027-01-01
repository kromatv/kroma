import { setTimeout } from 'node:timers/promises';
import { APP } from './adb';
import { AndroidApp } from './android-app';
import type { MoreHands, RemoteKey, Television, Versions } from './app';

const KEYS: Record<RemoteKey, string> = {
  Up: 'KEYCODE_DPAD_UP',
  Down: 'KEYCODE_DPAD_DOWN',
  Left: 'KEYCODE_DPAD_LEFT',
  Right: 'KEYCODE_DPAD_RIGHT',
  Enter: 'KEYCODE_DPAD_CENTER',
  Back: 'KEYCODE_BACK',
  PlayPause: 'KEYCODE_MEDIA_PLAY_PAUSE',
};

const AWAY_MS = 3000;
const BACK_MS = 2000;

/** The Android TV app, on the device plugged in, for a server on `port` of this computer. */
export class AndroidTv extends AndroidApp implements Television {
  readonly name = 'Android TV';
  readonly more: MoreHands = {
    hold: (key, ms) => this.hold(key, ms),
    leaveAndReturn: () => this.leaveAndReturn(),
    type: async (text) => void this.device.shell('input', 'text', text),
  };
  private readonly port: number;

  constructor(versions: Versions, port: number) {
    super(versions, 'LEANBACK_LAUNCHER');
    this.port = port;
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    await this.agree();
    for (const key of keys) {
      this.told('press', key);
      this.device.shell('input', 'keyevent', KEYS[key]);
    }
  }

  async agree(): Promise<void> {
    const front = this.device.shell('dumpsys window | grep mCurrentFocus || true');
    if (front.includes('/') && !front.includes(APP)) {
      this.told('agree', front.trim());
      this.device.shell('input', 'keyevent', KEYS.Enter);
    } else if (!front.includes(APP)) {
      this.told('front', front.trim());
    }
  }

  private told(what: string, more: string): void {
    process.stdout.write(`    ${new Date().toISOString().slice(14, 23)} ${what} ${more}\n`);
  }

  protected async prepare(): Promise<void> {
    this.device.bringBack(this.port);
  }

  private async hold(key: RemoteKey, ms: number): Promise<void> {
    await this.agree();
    this.device.shell('input', 'keyevent', '--duration', String(ms), KEYS[key]);
  }

  private async leaveAndReturn(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_HOME');
    await setTimeout(AWAY_MS);
    this.start();
    await setTimeout(BACK_MS);
  }
}
