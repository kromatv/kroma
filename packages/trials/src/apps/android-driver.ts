import { type ChildProcess, spawn } from 'node:child_process';
import { z } from 'zod';
import { until } from '../viewers/patience';
import { adb } from './adb';
import { type Driver, driverAnswers, openSession } from './webdriver';

const DRIVER = 'http://127.0.0.1:6790';
const DRIVER_MS = 60_000;
const SOURCE_MS = 15_000;
const INSTRUMENT = 'io.appium.uiautomator2.server.test/androidx.test.runner.AndroidJUnitRunner';
const SETTINGS = {
  waitForIdleTimeout: 0,
  waitForSelectorTimeout: 0,
  allowInvisibleElements: false,
};

/** The two files of the driver that reads the screen of an Android device, and the port of this
 * computer the app under trial looks for. */
export interface AndroidHands {
  readonly server: string;
  readonly runner: string;
  readonly port: number;
}

function letReflect(): void {
  for (const apps of ['', '_pre_p_apps', '_p_apps']) {
    adb('shell', 'settings', 'put', 'global', `hidden_api_policy${apps}`, '1');
  }
}

async function isUp(): Promise<true | undefined> {
  return (await driverAnswers(DRIVER)) || undefined;
}

/** The driver on the device plugged in, started again whenever Android stopped it. */
export class AndroidDriver {
  private running: ChildProcess | undefined;
  private session: Driver | undefined;

  constructor(private readonly hands: AndroidHands) {}

  /** What is on screen, as the XML of the driver, or nothing where it finds no still moment to
   * look: a screen that always moves. */
  async source(): Promise<string | undefined> {
    const driver = await this.ready();
    try {
      return z.string().parse(await driver.ask('/source', SOURCE_MS));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        return undefined;
      }
      throw error;
    }
  }

  async ready(): Promise<Driver> {
    if (this.session !== undefined && (await driverAnswers(DRIVER))) {
      return this.session;
    }
    await this.start();
    this.session = await openSession(DRIVER, { platformName: 'Android' });
    await this.session.tell('/appium/settings', { settings: SETTINGS });
    return this.session;
  }

  stop(): void {
    this.running?.kill();
  }

  private async start(): Promise<void> {
    this.stop();
    letReflect();
    adb('install', '-r', '-g', this.hands.server);
    adb('install', '-r', '-g', this.hands.runner);
    adb('forward', 'tcp:6790', 'tcp:6790');
    adb('reverse', `tcp:${this.hands.port}`, `tcp:${this.hands.port}`);
    this.running = spawn('adb', ['shell', 'am', 'instrument', '-w', INSTRUMENT], {
      stdio: 'ignore',
    });
    await until('the driver of the phone', DRIVER_MS, isUp);
  }
}
