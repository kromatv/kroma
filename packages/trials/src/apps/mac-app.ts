import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { run } from '../run';
import { until } from '../viewers/patience';
import type { RemoteKey, Television, Versions } from './app';

const APP = '/Applications/KROMA.app';
const PROGRAM = 'kroma-desktop';
const KEPT = 'tv.kroma.desktop';
const REPORTS = join(homedir(), 'Library', 'Logs', 'DiagnosticReports');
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

async function start(): Promise<void> {
  run('open', ['-a', APP]);
  await until('the window of the app', OPENS_MS, async () => {
    try {
      return script(`get name of window 1 of process "${PROGRAM}"`).trim() || undefined;
    } catch {
      return undefined;
    }
  });
  script(`set frontmost of process "${PROGRAM}" to true`);
  script(`set position of window 1 of process "${PROGRAM}" to {0, 0}`);
  script(`set size of window 1 of process "${PROGRAM}" to {${sizeOfScreen()}}`);
}

/** The app of the Mac disk image, on this Mac. */
export function macApp({ now, released }: Versions): Television {
  const openNew = async (dmg: string) => {
    quit();
    await setTimeout(CLOSES_MS);
    install(dmg);
    forget();
    await start();
  };
  const reopen = async () => {
    quit();
    await setTimeout(CLOSES_MS);
    await start();
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    await openNew(older);
    await useIt();
    quit();
    await setTimeout(CLOSES_MS);
    install(now);
    await start();
  };
  return {
    name: 'Mac app',
    open: () => openNew(now),
    reopen,
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    press: async (...keys) => {
      for (const key of keys) {
        script(`key code ${KEYS[key]}`);
      }
    },
    picture: async (file) => {
      run('screencapture', ['-x', '-m', file]);
    },
    trouble: async () =>
      existsSync(REPORTS) ? readdirSync(REPORTS).filter((name) => name.startsWith(PROGRAM)) : [],
    close: async () => quit(),
  };
}
