import { setTimeout } from 'node:timers/promises';
import { APP, adb } from './adb';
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

const ARROWS: Partial<Record<RemoteKey, number>> = { Up: 103, Down: 108, Left: 105, Right: 106 };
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
      this.device.shell('input', 'keyevent', KEYS[key]);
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

  private async hold(key: RemoteKey, ms: number): Promise<void> {
    await this.agree();
    const arrow = ARROWS[key];
    if (arrow === undefined) {
      this.device.shell('input', 'keyevent', '--duration', String(ms), KEYS[key]);
      return;
    }
    adb('emu', 'event', 'send', `EV_KEY:${arrow}:1`);
    await setTimeout(ms);
    adb('emu', 'event', 'send', `EV_KEY:${arrow}:0`);
  }

  private async leaveAndReturn(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_HOME');
    await setTimeout(AWAY_MS);
    this.start();
    await setTimeout(BACK_MS);
  }
}
