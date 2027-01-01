import { chmodSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { until } from '../viewers/patience';
import type { RemoteKey, Television, Versions, WindowShape } from './app';
import { InstalledApp } from './installed-app';
import { DESK, LinuxDesk } from './linux-desk';
import { opened } from './opened';
import type { Place } from './phone';

const OPENS_MS = 60_000;
const SETTLES_MS = 700;
const KEYS: Record<RemoteKey, string> = {
  Up: 'Up',
  Down: 'Down',
  Left: 'Left',
  Right: 'Right',
  Enter: 'Return',
  Back: 'Escape',
  PlayPause: 'space',
};

const SHAPES: Record<WindowShape, Place> = {
  smaller: { x: 200, y: 120, width: 1280, height: 800 },
  whole: { x: 0, y: 0, ...DESK },
};

/** The app of the Linux package, on a screen of its own that nobody sees. */
export class LinuxApp extends InstalledApp implements Television {
  readonly name = 'Linux app';
  readonly isComputer = true;
  private desk: LinuxDesk | undefined;
  private appImage: string;
  private readonly newest: string;

  constructor(versions: Versions) {
    super(versions);
    this.newest = versions.now;
    this.appImage = versions.now;
  }

  get type(): Television['type'] {
    return this.appImage === this.newest ? (text) => this.typeOut(text) : undefined;
  }

  async reopen(): Promise<void> {
    this.at().quit();
    const isGone = async () => (this.window() === undefined ? true : undefined);
    await until('the app closed', OPENS_MS, isGone);
    await this.openHere();
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    for (const key of keys) {
      this.at().hand('key', KEYS[key]);
    }
  }

  async shape(window: WindowShape): Promise<void> {
    const { x, y, width, height } = SHAPES[window];
    const id = opened('its window', this.window());
    this.at().hand('windowsize', id, String(width), String(height));
    this.at().hand('windowmove', id, String(x), String(y));
    await setTimeout(SETTLES_MS);
  }

  async picture(file: string): Promise<void> {
    this.at().picture(file);
  }

  async trouble(): Promise<string[]> {
    return this.at().trouble();
  }

  async close(): Promise<void> {
    this.desk?.leave();
  }

  protected async openNew(appImage: string): Promise<void> {
    this.desk?.leave();
    this.desk = new LinuxDesk();
    chmodSync(appImage, 0o755);
    this.appImage = appImage;
    await this.openHere();
  }

  protected async openOver(appImage: string): Promise<void> {
    chmodSync(appImage, 0o755);
    this.appImage = appImage;
    await this.reopen();
  }

  private at(): LinuxDesk {
    return opened(this.name, this.desk);
  }

  private window(): string | undefined {
    try {
      const all = this.at().hand('search', '--onlyvisible', '--name', '^KROMA$');
      return all.trim().split('\n').at(-1);
    } catch {
      return undefined;
    }
  }

  private async openHere(): Promise<void> {
    const desk = this.at();
    desk.open(this.appImage);
    const id = await until('the window of the app', OPENS_MS, async () => this.window());
    await until('the window as large as the screen', OPENS_MS, async () => {
      const isLarge = desk.hand('getwindowgeometry', id).includes(`${DESK.width}x${DESK.height}`);
      desk.hand('windowsize', id, String(DESK.width), String(DESK.height));
      await setTimeout(SETTLES_MS);
      return isLarge || undefined;
    });
    desk.hand('windowfocus', id);
  }

  private async typeOut(text: string): Promise<void> {
    this.at().hand('type', '--delay', '40', text);
  }
}
