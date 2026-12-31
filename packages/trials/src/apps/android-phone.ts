import { AndroidDevice } from './adb';
import { AndroidDriver, type AndroidHands } from './android-driver';
import { thingsIn } from './android-things';
import type { Versions } from './app';
import { InstalledApp } from './installed-app';
import { middleOf, type Phone, type Place, type Thing } from './phone';

/** The Android app, on the device plugged in, with the hands that read and press. */
export class AndroidPhone extends InstalledApp implements Phone {
  readonly name = 'Android phone';
  readonly computer = 'localhost';
  private readonly device = new AndroidDevice();
  private readonly driver: AndroidDriver;

  constructor(versions: Versions, hands: AndroidHands) {
    super(versions);
    this.driver = new AndroidDriver(hands);
  }

  async reopen(): Promise<void> {
    this.device.close();
    this.device.launch('LAUNCHER');
  }

  async things(): Promise<Thing[]> {
    return thingsIn(await this.driver.source());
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
    this.device.shell('input', 'text', text);
  }

  async enter(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_ENTER');
  }

  async follow(link: string): Promise<void> {
    const view = ['-a', 'android.intent.action.VIEW', '-d', link, 'tv.kroma.app'];
    this.device.shell('am', 'start', '-W', ...view);
  }

  async back(): Promise<void> {
    this.device.shell('input', 'keyevent', 'KEYCODE_BACK');
  }

  async picture(file: string): Promise<void> {
    this.device.picture(file);
  }

  async trouble(): Promise<string[]> {
    return this.device.trouble();
  }

  async close(): Promise<void> {
    this.device.close();
    this.driver.stop();
  }

  protected async openNew(apk: string): Promise<void> {
    this.device.install(apk);
    await this.driver.ready();
    this.device.launch('LAUNCHER');
  }

  protected async openOver(apk: string): Promise<void> {
    this.device.replace(apk);
    this.device.launch('LAUNCHER');
  }
}
