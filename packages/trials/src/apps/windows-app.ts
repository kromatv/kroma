import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inTurn } from '../in-turn';
import type { RemoteKey, Television, Versions, WindowShape } from './app';
import { InstalledApp } from './installed-app';
import { forWindows, SHARED, type WindowsHands, windowsHands } from './windows-hands';

const KEYS: Record<RemoteKey, number> = {
  Up: 0x26,
  Down: 0x28,
  Left: 0x25,
  Right: 0x27,
  Enter: 0x0d,
  Back: 0x1b,
  PlayPause: 0x20,
};
const CRASHED = /panicked|init failed|unhandled|uncaught|TypeError|ReferenceError/i;

/** The app of the Windows installer, on the Windows computer this Linux runs in. */
export class WindowsApp extends InstalledApp implements Television {
  readonly name = 'Windows app';
  readonly isComputer = true;
  readonly isSlow = true;
  private hands: WindowsHands | undefined;

  constructor(
    versions: Versions,
    private readonly shared = SHARED,
  ) {
    super(versions);
  }

  async reopen(): Promise<void> {
    await this.ask('close');
    await this.ask('open');
  }

  press(...keys: readonly RemoteKey[]): Promise<void> {
    return inTurn(keys, (key) => this.ask('press', String(KEYS[key])));
  }

  async shape(window: WindowShape): Promise<void> {
    await this.ask('shape', window);
  }

  async picture(file: string): Promise<void> {
    const picture = join(this.shared, 'screen.png');
    await this.ask('picture', forWindows(picture));
    copyFileSync(picture, file);
  }

  async trouble(): Promise<string[]> {
    const crashes = await this.ask('crashes');
    return [...this.said().filter((line) => CRASHED.test(line)), crashes].filter(Boolean);
  }

  async close(): Promise<void> {
    await this.ask('close');
    this.hands?.stop();
  }

  protected async openNew(setup: string): Promise<void> {
    await this.ask('forget');
    await this.openOver(setup);
  }

  protected async openOver(setup: string): Promise<void> {
    const here = join(this.shared, 'setup.exe');
    mkdirSync(this.shared, { recursive: true });
    copyFileSync(setup, here);
    await this.ask('install', forWindows(here));
    await this.ask('open');
  }

  private said(): string[] {
    const log = join(this.shared, 'app.log');
    return existsSync(log) ? readFileSync(log, 'utf8').split('\n') : [];
  }

  private ask(verb: string, rest?: string): Promise<string> {
    this.hands ??= windowsHands(this.shared);
    return this.hands.ask(verb, rest);
  }
}
