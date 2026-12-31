import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { run } from '../run';
import { until } from '../viewers/patience';
import type { RemoteKey, Television, Versions } from './app';

const OPENS_MS = 60_000;
const SETTLES_MS = 700;
const KEYS: Partial<Record<RemoteKey, string>> = {
  Enter: 'Return',
  Back: 'Escape',
  PlayPause: 'space',
};
const CRASHED =
  /panicked|segmentation fault|core dumped|unhandled|uncaught|TypeError|ReferenceError/i;
const SIZE = { width: 1920, height: 1080 };
const SILENT_SOUND_CARD = [
  '-n',
  '--exit-idle-time=-1',
  '--load=module-null-sink',
  '--load=module-native-protocol-unix',
];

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
    XDG_RUNTIME_DIR: home,
    APPIMAGE_EXTRACT_AND_RUN: '1',
    WEBKIT_DISABLE_DMABUF_RENDERER: '1',
    LIBGL_ALWAYS_SOFTWARE: '1',
    KROMA_MPV_VO: 'x11',
  };
}

let desks = 0;

function desk(): Desk {
  const home = mkdtempSync(join(tmpdir(), 'kroma-trials-linux-'));
  desks += 1;
  return { display: `:${desks * 100 + (process.pid % 100)}`, home, log: join(home, 'app.log') };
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

// The player of the app has a process group of its own, and the folder of the trial in its words.
function endPlayers({ home }: Desk): void {
  spawnSync('pkill', ['-f', `input-ipc-server=${home}`]);
}

/** The app of the Linux package, on a screen of its own that nobody sees. */
export function linuxApp({ now, released }: Versions): Television {
  let place = desk();
  let appImage = now;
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
    await until('the window as large as the screen', OPENS_MS, async () => {
      const isLarge = xdo('getwindowgeometry', id).includes(`${SIZE.width}x${SIZE.height}`);
      xdo('windowsize', id, String(SIZE.width), String(SIZE.height));
      await setTimeout(SETTLES_MS);
      return isLarge || undefined;
    });
    xdo('windowfocus', id);
  };
  const type = async (text: string) => {
    xdo('type', '--delay', '40', text);
  };
  const quit = () => {
    end(started.pop());
    endPlayers(place);
  };
  const leave = () => {
    quit();
    started.splice(0).forEach(end);
  };
  const openNew = async (version: string) => {
    leave();
    place = desk();
    appImage = version;
    chmodSync(appImage, 0o755);
    const screen = `${SIZE.width}x${SIZE.height}x24`;
    started.push(launch(place, 'pulseaudio', SILENT_SOUND_CARD));
    started.push(launch(place, 'Xvfb', [place.display, '-screen', '0', screen]));
    await openApp();
  };
  const reopen = async () => {
    quit();
    await until('the app closed', OPENS_MS, async () => ((await window()) ? undefined : true));
    await openApp();
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    await openNew(older);
    await useIt();
    appImage = now;
    await reopen();
  };
  process.once('exit', () => started.forEach(end));

  return {
    name: 'Linux app',
    open: () => openNew(now),
    reopen,
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    press: async (...keys) => {
      for (const key of keys) {
        xdo('key', KEYS[key] ?? key);
      }
    },
    get type() {
      return appImage === now ? type : undefined;
    },
    picture: async (file) => {
      run('import', ['-display', place.display, '-window', 'root', file]);
    },
    trouble: async () =>
      readFileSync(place.log, 'utf8')
        .split('\n')
        .filter((line) => CRASHED.test(line)),
    close: async () => leave(),
  };
}
