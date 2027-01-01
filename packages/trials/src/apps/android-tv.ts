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

const SLOW_MS = 150;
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
  private readonly newest: string;
  private isOlder = false;

  constructor(versions: Versions, port: number) {
    super(versions, 'LEANBACK_LAUNCHER');
    this.port = port;
    this.newest = versions.now;
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    await this.agree();
    const held = this.isOlder ? ['--duration', String(SLOW_MS)] : [];
    for (const key of keys) {
      this.device.shell('input', 'keyevent', ...held, KEYS[key]);
    }
  }

  async agree(): Promise<void> {
    const front = this.device.shell('dumpsys window | grep mCurrentFocus || true');
    if (front.includes('/') && !front.includes(APP)) {
      this.device.shell('input', 'keyevent', KEYS.Enter);
    }
  }

  protected async prepare(): Promise<void> {
    this.device.bringBack(this.port);
  }

  protected override openNew(apk: string): Promise<void> {
    this.isOlder = apk !== this.newest;
    return super.openNew(apk);
  }

  protected override openOver(apk: string): Promise<void> {
    this.isOlder = apk !== this.newest;
    return super.openOver(apk);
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
