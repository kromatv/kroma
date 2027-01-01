import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readLines } from '../read/words';
import { tryUpTo } from '../viewers/patience';
import { APP } from './adb';
import { AndroidApp } from './android-app';
import { AndroidDriver, type AndroidHands } from './android-driver';
import { lettersHeld, thingsIn } from './android-things';
import type { Versions } from './app';
import { middleOf, type Phone, type Place, type Point, type Thing } from './phone';

const TYPINGS = 3;
const DRAG_MS = 200;
const PICTURE = join(mkdtempSync(join(tmpdir(), 'kroma-trials-phone-')), 'screen.png');
const ICON = /^\S{1,2} /;

/** The Android app, on the device plugged in, with the hands that read and press. */
export class AndroidPhone extends AndroidApp implements Phone {
  readonly computer = 'localhost';
  private readonly driver: AndroidDriver;
  private isStuck = false;

  constructor(
    versions: Versions,
    hands: AndroidHands,
    readonly name = 'Android phone',
  ) {
    super(versions, 'LAUNCHER');
    this.driver = new AndroidDriver(hands);
  }

  async things(): Promise<Thing[]> {
    const source = await this.source();
    return source === undefined ? this.thingsInPicture() : thingsIn(source, APP);
  }

  async tap(place: Place): Promise<void> {
    const { x, y } = middleOf(place);
    this.device.shell('input', 'tap', String(Math.round(x)), String(Math.round(y)));
  }

  async scroll(): Promise<void> {
    const [across, high] = this.device.size();
    this.swipe({ x: across / 2, y: high * 0.71 }, { x: across / 2, y: high * 0.29 }, 400);
  }

  async drag(from: Point, to: Point): Promise<void> {
    this.swipe(from, to, DRAG_MS);
  }

  async erase(letters: number): Promise<void> {
    const keys = Array.from({ length: letters }, () => 'KEYCODE_DEL');
    this.device.shell('input', 'keyevent', 'KEYCODE_MOVE_END', ...keys);
  }

  async type(text: string): Promise<void> {
    if (this.isStuck) {
      Array.from(text).forEach((letter) => this.device.shell('input', 'text', letter));
      return;
    }
    await tryUpTo(TYPINGS, async () => {
      this.device.shell('input', 'text', text);
      const held = lettersHeld((await this.source()) ?? '') ?? text.length;
      if (held < text.length) {
        await this.erase(held);
      }
      return held >= text.length;
    });
  }

  async enter(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_ENTER');
  }

  async follow(link: string): Promise<void> {
    const view = ['-a', 'android.intent.action.VIEW', '-d', link, APP];
    this.device.shell('am', 'start', '-W', ...view);
  }

  async back(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_BACK');
  }

  override async close(): Promise<void> {
    await super.close();
    this.driver.stop();
  }

  protected async prepare(): Promise<void> {
    await this.driver.ready();
  }

  protected override openOver(apk: string): Promise<void> {
    this.isStuck = false;
    return super.openOver(apk);
  }

  private swipe(from: Point, to: Point, ms: number): void {
    const points = [from.x, from.y, to.x, to.y].map((at) => String(Math.round(at)));
    this.device.shell('input', 'swipe', ...points, String(ms));
  }

  private async source(): Promise<string | undefined> {
    const source = this.isStuck ? undefined : await this.driver.source();
    this.isStuck = source === undefined;
    return source;
  }

  private async thingsInPicture(): Promise<Thing[]> {
    await this.picture(PICTURE);
    return readLines(PICTURE).flatMap(({ text, place }) =>
      [...new Set([text, text.replace(ICON, '')])].map((name) => ({ name, place })),
    );
  }
}
