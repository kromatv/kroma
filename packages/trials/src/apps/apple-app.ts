import type { TrialApp } from './app';
import { type AppleDriver, appleDriver } from './apple-driver';
import { type AppleDevice, AppleSimulator } from './apple-simulator';
import { opened } from './opened';

/** What a trial on one of Apple's simulators starts from: the app, and the driver's archive. */
export interface AppleKit {
  readonly app: string;
  readonly driver: string;
}

interface Hand {
  readonly device: AppleSimulator;
  readonly driver: AppleDriver;
}

/** An app of `kit` on a simulated device of Apple's, made for the trial. */
export abstract class AppleApp implements TrialApp {
  abstract readonly name: string;
  protected abstract readonly model: AppleDevice;
  private hand: Hand | undefined;

  constructor(private readonly kit: AppleKit) {}

  async open(): Promise<void> {
    await this.close();
    const device = new AppleSimulator(this.model);
    device.install(this.kit.app);
    device.launch();
    this.hand = { device, driver: await appleDriver(this.kit.driver, device) };
  }

  async reopen(): Promise<void> {
    this.held().device.close();
    this.held().device.launch();
  }

  async picture(file: string): Promise<void> {
    this.held().device.picture(file);
  }

  async trouble(): Promise<string[]> {
    return this.held().device.trouble();
  }

  async close(): Promise<void> {
    const { hand } = this;
    this.hand = undefined;
    hand?.driver.stop();
    hand?.device.forget();
  }

  protected held(): Hand {
    return opened(this.name, this.hand);
  }
}
