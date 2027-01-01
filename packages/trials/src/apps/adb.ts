import { run } from '../run';

/** What Android calls KROMA. */
export const APP = 'tv.kroma.app';
const FAILED =
  /FATAL EXCEPTION|ReactNativeJS.*(TypeError|ReferenceError|RangeError|Invariant|Unhandled)/;

const EMPTY_LOGS = 'logcat -b main -b system -b crash -c';
const MOST_LINES = 40;
const LOST = /device offline|no devices\/emulators found|device '[^']*' not found|ETIMEDOUT/;
const LOST_MS = 60_000;
const ANSWERS_MS = 120_000;

/** Runs `adb`, and waits once for a device that went away or stopped to answer. */
export function adb(...args: readonly string[]): string {
  try {
    return run('adb', args, { longestMs: ANSWERS_MS });
  } catch (problem) {
    if (!LOST.test(String(problem))) {
      throw problem;
    }
    process.stderr.write(`    asked again: ${String(problem)}\n`);
    run('adb', /ETIMEDOUT/.test(String(problem)) ? ['reconnect'] : ['reconnect', 'offline']);
    run('adb', ['wait-for-device'], { longestMs: LOST_MS });
    return run('adb', args, { longestMs: ANSWERS_MS });
  }
}

function stillAnimations(): void {
  for (const kind of ['window_animation', 'transition_animation', 'animator_duration']) {
    adb('shell', 'settings', 'put', 'global', `${kind}_scale`, '0');
  }
}

// The programs of an emulated device that are too slow would speak over the app.
function hideOtherAppsTroubles(): void {
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
}

function uninstall(): void {
  if (adb('shell', 'pm', 'list', 'packages', APP).includes(APP)) {
    adb('uninstall', APP);
  }
}

/** The one Android device `adb` sees, plugged in or emulated, and KROMA on it. */
export class AndroidDevice {
  shell(...words: readonly string[]): string {
    return adb('shell', ...words);
  }

  /** Puts the app on the device as if it had never been there. */
  install(apk: string): void {
    stillAnimations();
    hideOtherAppsTroubles();
    uninstall();
    adb('install', '-g', apk);
    adb('shell', `${EMPTY_LOGS} || ${EMPTY_LOGS}`);
  }

  /** Puts another version of the app over the one there, which keeps what it holds. */
  replace(apk: string): void {
    adb('install', '-r', '-g', apk);
  }

  /** Starts the app from the entry of a launcher. */
  launch(from: string): void {
    adb('shell', 'monkey', '-p', APP, '-c', `android.intent.category.${from}`, '1');
  }

  /** Closes the app, which keeps what it holds. */
  close(): void {
    adb('shell', 'am', 'force-stop', APP);
  }

  /** How many points the screen has across and down. */
  size(): readonly [number, number] {
    const [, across, high] = /(\d{3,5})x(\d{3,5})/.exec(adb('shell', 'wm', 'size')) ?? [];
    return [Number(across ?? 1080), Number(high ?? 2400)];
  }

  picture(file: string): void {
    adb('shell', 'screencap', '-p', '/sdcard/trial.png');
    adb('pull', '/sdcard/trial.png', file);
  }

  trouble(): string[] {
    const crashes = adb('logcat', '-b', 'crash', '-d').split('\n');
    const lines = adb('logcat', '-d').split('\n');
    return [
      ...(crashes.some((line) => line.includes(APP)) ? crashes.slice(0, MOST_LINES) : []),
      ...lines.filter((line) => FAILED.test(line)),
    ];
  }

  /** Makes `localhost:port` lead to this computer from the device. */
  bringBack(port: number): void {
    adb('reverse', `tcp:${port}`, `tcp:${port}`);
  }
}
