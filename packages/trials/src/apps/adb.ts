import { run } from '../run';

const APP = 'tv.kroma.app';
const FAILED =
  /FATAL EXCEPTION|ReactNativeJS.*(TypeError|ReferenceError|RangeError|Invariant|Unhandled)/;

/** The Android device plugged in, or the emulator that runs, and KROMA on it. */
export interface AndroidDevice {
  readonly shell: (...words: readonly string[]) => string;
  /** Puts the app on the device as if it had never been there. */
  readonly install: (apk: string) => void;
  /** Puts another version of the app over the one there, which keeps what it holds. */
  readonly replace: (apk: string) => void;
  /** Starts the app from the icon of a phone or the banner of a television. */
  readonly launch: (from: 'LAUNCHER' | 'LEANBACK_LAUNCHER') => void;
  /** Closes the app, which keeps what it holds. */
  readonly close: () => void;
  readonly picture: (file: string) => void;
  readonly trouble: () => string[];
  /** Makes `localhost:port` lead to this computer from the device. */
  readonly bringBack: (port: number) => void;
}

const LOST = /device offline|no devices\/emulators found|device '[^']*' not found/;
const LOST_MS = 60_000;

/** Runs `adb`, and waits once for a device that went away and comes back. */
export function adb(...args: readonly string[]): string {
  try {
    return run('adb', args);
  } catch (problem) {
    if (!LOST.test(String(problem))) {
      throw problem;
    }
    run('adb', ['reconnect', 'offline']);
    run('adb', ['wait-for-device'], { longestMs: LOST_MS });
    return run('adb', args);
  }
}

function stillAnimations(): void {
  for (const kind of ['window_animation', 'transition_animation', 'animator_duration']) {
    adb('shell', 'settings', 'put', 'global', `${kind}_scale`, '0');
  }
}

function uninstall(): void {
  if (adb('shell', 'pm', 'list', 'packages', APP).includes(APP)) {
    adb('uninstall', APP);
  }
}

/** The one Android device `adb` sees. */
export function androidDevice(): AndroidDevice {
  return {
    shell: (...words) => adb('shell', ...words),
    install: (apk) => {
      stillAnimations();
      uninstall();
      adb('install', '-g', apk);
      adb('logcat', '-b', 'all', '-c');
    },
    replace: (apk) => {
      adb('install', '-r', '-g', apk);
    },
    launch: (from) => {
      adb('shell', 'monkey', '-p', APP, '-c', `android.intent.category.${from}`, '1');
    },
    close: () => {
      adb('shell', 'am', 'force-stop', APP);
    },
    picture: (file) => {
      adb('shell', 'screencap', '-p', '/sdcard/trial.png');
      adb('pull', '/sdcard/trial.png', file);
    },
    trouble: () => [
      ...adb('logcat', '-b', 'crash', '-d')
        .split('\n')
        .filter((line) => line.includes(APP)),
      ...adb('logcat', '-d')
        .split('\n')
        .filter((line) => FAILED.test(line)),
    ],
    bringBack: (port) => {
      adb('reverse', `tcp:${port}`, `tcp:${port}`);
    },
  };
}
