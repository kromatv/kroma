import { type ChildProcess, spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';
import { until } from '../viewers/patience';
import type { RemoteKey, Television } from './app';

const OPENS_MS = 60_000;
const KEYS: Partial<Record<RemoteKey, string>> = { Enter: 'Return', Back: 'Escape', PlayPause: 'space' };
const CRASHED = /panicked|segmentation fault|core dumped|unhandled|uncaught|TypeError|ReferenceError/i;
const SIZE = { width: 1920, height: 1080 };

interface Desk {
  readonly display: string;
  readonly home: string;
  readonly log: string;
}

function environment({ display, home }: Desk): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DISPLAY: display,
    HOME: home,
    XDG_DATA_HOME: join(home, 'data'),
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'),
    APPIMAGE_EXTRACT_AND_RUN: '1',
    WEBKIT_DISABLE_DMABUF_RENDERER: '1',
    LIBGL_ALWAYS_SOFTWARE: '1',
  };
}

function desk(): Desk {
  const home = mkdtempSync(join(tmpdir(), 'kroma-trials-linux-'));
  return { display: `:${100 + (process.pid % 900)}`, home, log: join(home, 'app.log') };
}

function launch(place: Desk, program: string, args: readonly string[]): ChildProcess {
  const log = openSync(place.log, 'a');
  return spawn(program, args, {
    detached: true,
    env: environment(place),
    stdio: ['ignore', log, log],
  });
}

function end(child: ChildProcess | undefined): void {
  if (child?.pid !== undefined && child.exitCode === null) {
    process.kill(-child.pid, 'SIGTERM');
  }
}

/** The app of the Linux package at `appImage`, on a screen of its own that nobody sees. */
export function linuxApp(appImage: string): Television {
  const place = desk();
  const started: ChildProcess[] = [];
  const xdo = (...args: readonly string[]) =>
    run('env', [`DISPLAY=${place.display}`, 'xdotool', ...args]);

  const window = async (): Promise<string | undefined> => {
    try {
      return xdo('search', '--onlyvisible', '--name', '^KROMA$').trim().split('\n').at(-1);
    } catch {
      return undefined;
    }
  };
  const openApp = async () => {
    started.push(launch(place, 'dbus-run-session', ['--', appImage]));
    const id = await until('the window of the app', OPENS_MS, window);
    xdo('windowsize', id, String(SIZE.width), String(SIZE.height));
    xdo('windowfocus', id);
  };
  const quit = () => end(started.pop());
  process.once('exit', () => started.forEach(end));

  return {
    name: 'Linux app',
    open: async () => {
      chmodSync(appImage, 0o755);
      const screen = `${SIZE.width}x${SIZE.height}x24`;
      started.push(launch(place, 'Xvfb', [place.display, '-screen', '0', screen]));
      await openApp();
    },
    reopen: async () => {
      quit();
      await until('the app closed', OPENS_MS, async () => ((await window()) ? undefined : true));
      await openApp();
    },
    press: async (...keys) => {
      for (const key of keys) {
        xdo('key', KEYS[key] ?? key);
      }
    },
    type: async (text) => {
      xdo('type', '--delay', '40', text);
    },
    picture: async (file) => {
      run('import', ['-display', place.display, '-window', 'root', file]);
    },
    trouble: async () =>
      readFileSync(place.log, 'utf8')
        .split('\n')
        .filter((line) => CRASHED.test(line)),
    close: async () => {
      quit();
      quit();
    },
  };
}
