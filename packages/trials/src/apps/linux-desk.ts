import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';

const CRASHED =
  /panicked|segmentation fault|core dumped|unhandled|uncaught|TypeError|ReferenceError/i;
const SILENT_SOUND_CARD = [
  '-n',
  '--exit-idle-time=-1',
  '--load=module-null-sink',
  '--load=module-native-protocol-unix',
];
/** The screen of a desk, and the size its app is given. */
export const DESK = { width: 1920, height: 1080 };

let desks = 0;

function end(child: ChildProcess | undefined): void {
  if (child?.pid !== undefined && child.exitCode === null) {
    process.kill(-child.pid, 'SIGTERM');
  }
}

/** A Linux computer inside this one: a screen nobody sees, a sound card nobody hears, and a home
 * folder of its own. */
export class LinuxDesk {
  private readonly display: string;
  private readonly home = mkdtempSync(join(tmpdir(), 'kroma-trials-linux-'));
  private readonly started: ChildProcess[] = [];
  private app: ChildProcess | undefined;

  constructor() {
    desks += 1;
    this.display = `:${desks * 100 + (process.pid % 100)}`;
    process.once('exit', () => this.leave());
    const screen = `${DESK.width}x${DESK.height}x24`;
    this.started.push(
      this.launch('pulseaudio', SILENT_SOUND_CARD),
      this.launch('Xvfb', [this.display, '-screen', '0', screen]),
    );
  }

  open(appImage: string): void {
    this.app = this.launch('dbus-run-session', ['--', appImage]);
  }

  /** Ends the app, and its player, which has a process group of its own and this home in its words. */
  quit(): void {
    end(this.app);
    this.app = undefined;
    spawnSync('pkill', ['-f', `input-ipc-server=${this.home}`]);
  }

  /** Ends all that runs on the desk. */
  leave(): void {
    this.quit();
    this.started.splice(0).forEach(end);
  }

  /** Presses keys and moves windows. */
  hand(...args: readonly string[]): string {
    return run('env', [`DISPLAY=${this.display}`, 'xdotool', ...args]);
  }

  picture(file: string): void {
    run('import', ['-display', this.display, '-window', 'root', file]);
  }

  trouble(): string[] {
    const log = readFileSync(join(this.home, 'app.log'), 'utf8');
    return log.split('\n').filter((line) => CRASHED.test(line));
  }

  private launch(program: string, args: readonly string[]): ChildProcess {
    const log = openSync(join(this.home, 'app.log'), 'a');
    return spawn(program, args, {
      detached: true,
      env: this.environment(),
      stdio: ['ignore', log, log],
    });
  }

  private environment(): NodeJS.ProcessEnv {
    return {
      ...process.env,
      DISPLAY: this.display,
      HOME: this.home,
      XDG_DATA_HOME: join(this.home, 'data'),
      XDG_CONFIG_HOME: join(this.home, 'config'),
      XDG_CACHE_HOME: join(this.home, 'cache'),
      XDG_RUNTIME_DIR: this.home,
      APPIMAGE_EXTRACT_AND_RUN: '1',
      WEBKIT_DISABLE_DMABUF_RENDERER: '1',
      LIBGL_ALWAYS_SOFTWARE: '1',
      KROMA_MPV_VO: 'x11',
    };
  }
}
