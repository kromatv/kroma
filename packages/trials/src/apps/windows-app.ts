import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inTurn } from '../in-turn';
import type { RemoteKey, Television } from './app';
import { InstalledApp } from './installed-app';
import { forWindows, SHARED, type WindowsHands, windowsHands } from './windows-hands';

const PICTURE = join(SHARED, 'screen.png');
const SETUP = join(SHARED, 'setup.exe');
const LOG = join(SHARED, 'app.log');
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
  private hands: WindowsHands | undefined;

  async reopen(): Promise<void> {
    await this.ask('close');
    await this.ask('open');
  }

  press(...keys: readonly RemoteKey[]): Promise<void> {
    return inTurn(keys, (key) => this.ask('press', String(KEYS[key])));
  }

  async picture(file: string): Promise<void> {
    await this.ask('picture', forWindows(PICTURE));
    copyFileSync(PICTURE, file);
  }

  async trouble(): Promise<string[]> {
    const crashes = await this.ask('crashes');
    const lines = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n') : [];
    return [...lines.filter((line) => CRASHED.test(line)), ...(crashes === '' ? [] : [crashes])];
  }

  async close(): Promise<void> {
    await this.ask('close');
    this.hands?.stop();
  }

  protected async openNew(setup: string): Promise<void> {
    await this.install(setup);
    await this.ask('forget');
    await this.ask('open');
  }

  protected async openOver(setup: string): Promise<void> {
    await this.install(setup);
    await this.ask('open');
  }

  private async install(setup: string): Promise<void> {
    mkdirSync(SHARED, { recursive: true });
    copyFileSync(setup, SETUP);
    await this.ask('install', forWindows(SETUP));
  }

  private ask(verb: string, rest?: string): Promise<string> {
    this.hands ??= windowsHands();
    return this.hands.ask(verb, rest);
  }
}
