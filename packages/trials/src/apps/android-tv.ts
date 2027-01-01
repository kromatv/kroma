import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import { tryUpTo } from '../viewers/patience';
import { adb } from './adb';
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

const QUESTION = 'AddChannelActivity';
const ANSWERS = 3;
const ANSWERED_MS = 1500;
const SLOW_MS = 150;
const SCAN: Record<string, string> = {
  Up: 'KEY_UP',
  Down: 'KEY_DOWN',
  Left: 'KEY_LEFT',
  Right: 'KEY_RIGHT',
  Enter: 'KEY_ENTER',
  Back: 'KEY_BACK',
};
const AWAY_MS = 3000;
const BACK_MS = 2000;

/** The Android TV app, on the device plugged in, for a server on `port` of this computer. */
export class AndroidTv extends AndroidApp implements Television {
  readonly more: MoreHands = {
    hold: (key, ms) => this.hold(key, ms),
    leaveAndReturn: () => this.leaveAndReturn(),
    type: async (text) => void this.device.shell('input', 'text', text),
  };
  private readonly port: number;
  private readonly newest: string;
  private isOlder = false;

  constructor(
    versions: Versions,
    port: number,
    readonly name = 'Android TV',
  ) {
    super(versions, 'LEANBACK_LAUNCHER');
    this.port = port;
    this.newest = versions.now;
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    await this.agree();
    await inTurn(keys, async (key) => {
      adb('emu', 'event', 'send', `EV_KEY:${SCAN[key]}:1`);
      await setTimeout(120);
      adb('emu', 'event', 'send', `EV_KEY:${SCAN[key]}:0`);
      await setTimeout(150);
    });
  }

  /** Answers the question the television lays over the app, once: an OK too many is the app's. */
  async agree(): Promise<void> {
    await tryUpTo(ANSWERS, async () => {
      if (!this.isAsked()) {
        return true;
      }
      this.device.shell('input', 'keyevent', KEYS.Enter);
      await setTimeout(ANSWERED_MS);
      return !this.isAsked();
    });
  }

  private isAsked(): boolean {
    return this.device.shell('dumpsys window | grep mCurrentFocus || true').includes(QUESTION);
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
