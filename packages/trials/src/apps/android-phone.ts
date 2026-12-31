import { tryUpTo } from '../viewers/patience';
import { APP } from './adb';
import { AndroidApp } from './android-app';
import { AndroidDriver, type AndroidHands } from './android-driver';
import { lettersHeld, thingsIn } from './android-things';
import type { Versions } from './app';
import { middleOf, type Phone, type Place, type Thing } from './phone';

const TYPINGS = 3;

/** The Android app, on the device plugged in, with the hands that read and press. */
export class AndroidPhone extends AndroidApp implements Phone {
  readonly name = 'Android phone';
  readonly computer = 'localhost';
  private readonly driver: AndroidDriver;

  constructor(versions: Versions, hands: AndroidHands) {
    super(versions, 'LAUNCHER');
    this.driver = new AndroidDriver(hands);
  }

  async things(): Promise<Thing[]> {
    return thingsIn(await this.driver.source(), APP);
  }

  async tap(place: Place): Promise<void> {
    const { x, y } = middleOf(place);
    this.device.shell('input', 'tap', String(Math.round(x)), String(Math.round(y)));
  }

  async scroll(): Promise<void> {
    this.device.shell('input', 'swipe', '540', '1700', '540', '700', '400');
  }

  async erase(letters: number): Promise<void> {
    const keys = Array.from({ length: letters }, () => 'KEYCODE_DEL');
    this.device.shell('input', 'keyevent', 'KEYCODE_MOVE_END', ...keys);
  }

  async type(text: string): Promise<void> {
    await tryUpTo(TYPINGS, async () => {
      this.device.shell('input', 'text', text);
      const held = lettersHeld(await this.driver.source()) ?? text.length;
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
}
