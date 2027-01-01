import { AndroidDevice } from './adb';
import type { Versions } from './app';
import { InstalledApp } from './installed-app';

/** Where a person starts the app from: the icon of a phone or the banner of a television. */
export type Launcher = 'LAUNCHER' | 'LEANBACK_LAUNCHER';

/** An app of Android on the device plugged in. */
export abstract class AndroidApp extends InstalledApp {
  readonly isSlow = true;
  protected readonly device = new AndroidDevice();

  constructor(
    versions: Versions,
    private readonly launcher: Launcher,
  ) {
    super(versions);
  }

  async reopen(): Promise<void> {
    this.device.close();
    this.start();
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
    await this.prepare();
    this.start();
  }

  protected async openOver(apk: string): Promise<void> {
    this.device.replace(apk);
    this.start();
  }

  /** What the app needs of the device before it starts for the first time. */
  protected abstract prepare(): Promise<void>;

  protected start(): void {
    this.device.launch(this.launcher);
  }
}
