import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { run } from '../run';
import { until } from '../viewers/patience';
import type { RemoteKey, Television, WindowShape } from './app';
import { crashReports } from './crash-reports';
import { InstalledApp } from './installed-app';

const APP = '/Applications/KROMA.app';
const PROGRAM = 'kroma-desktop';
const KEPT = 'tv.kroma.desktop';
const SAID = join(tmpdir(), 'kroma-desktop-said.txt');
const WRONG = /panicked|failed|unavailable/;
const NO_GRAPHICS = /render setup failed \(rc=-2\)/;
const OPENS_MS = 60_000;
const CLOSES_MS = 1500;
const KEYS: Record<RemoteKey, number> = {
  Up: 126,
  Down: 125,
  Left: 123,
  Right: 124,
  Enter: 36,
  Back: 53,
  PlayPause: 49,
};

function said(): string[] {
  return existsSync(SAID) ? readFileSync(SAID, 'utf8').split('\n') : [];
}

function script(words: string): string {
  return run('osascript', ['-e', `tell application "System Events" to ${words}`]);
}

function quit(): void {
  spawnSync('pkill', ['-x', PROGRAM]);
}

function install(dmg: string): void {
  const disk = mkdtempSync(join(tmpdir(), 'kroma-trials-disk-'));
  run('hdiutil', ['attach', '-nobrowse', '-quiet', '-mountpoint', disk, dmg]);
  rmSync(APP, { recursive: true, force: true });
  run('ditto', [join(disk, 'KROMA.app'), APP]);
  run('hdiutil', ['detach', '-quiet', disk]);
  run('xattr', ['-cr', APP]);
}

function forget(): void {
  for (const part of ['Application Support', 'WebKit', 'Caches', 'Saved Application State']) {
    const folder = join(homedir(), 'Library', part);
    for (const name of [KEPT, PROGRAM, `${KEPT}.savedState`]) {
      rmSync(join(folder, name), { recursive: true, force: true });
    }
  }
}

function sizeOfScreen(): string {
  return run('osascript', ['-e', 'tell application "Finder" to get bounds of window of desktop'])
    .trim()
    .split(', ')
    .slice(2)
    .join(', ');
}

function give(window: WindowShape): void {
  const [place, size] = window === 'whole' ? ['0, 0', sizeOfScreen()] : ['100, 80', '1000, 640'];
  script(`set position of window 1 of process "${PROGRAM}" to {${place}}`);
  script(`set size of window 1 of process "${PROGRAM}" to {${size}}`);
}

async function start(): Promise<void> {
  run('open', ['--stderr', SAID, '-a', APP]);
  await until('the window of the app', OPENS_MS, async () => {
    try {
      return script(`get name of window 1 of process "${PROGRAM}"`).trim() || undefined;
    } catch {
      return undefined;
    }
  });
  script(`set frontmost of process "${PROGRAM}" to true`);
  give('whole');
}

async function quitAndWait(): Promise<void> {
  quit();
  await setTimeout(CLOSES_MS);
}

/** The app of the Mac disk image, on this Mac. */
export class MacApp extends InstalledApp implements Television {
  readonly name = 'Mac app';
  readonly isComputer = true;

  async reopen(): Promise<void> {
    await quitAndWait();
    await start();
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    for (const key of keys) {
      script(`key code ${KEYS[key]}`);
    }
  }

  async shape(window: WindowShape): Promise<void> {
    give(window);
  }

  async picture(file: string): Promise<void> {
    run('screencapture', ['-x', '-m', file]);
  }

  async trouble(): Promise<string[]> {
    return [
      ...crashReports(PROGRAM),
      ...said().filter((line) => WRONG.test(line) && !NO_GRAPHICS.test(line)),
    ];
  }

  filmUnseen(): string | undefined {
    return said().some((line) => NO_GRAPHICS.test(line))
      ? 'This Mac has no graphics card, so the picture itself needs another one'
      : undefined;
  }

  async close(): Promise<void> {
    quit();
  }

  protected async openNew(dmg: string): Promise<void> {
    await quitAndWait();
    forget();
    await this.openOver(dmg);
  }

  protected async openOver(dmg: string): Promise<void> {
    await quitAndWait();
    install(dmg);
    await start();
  }
}
