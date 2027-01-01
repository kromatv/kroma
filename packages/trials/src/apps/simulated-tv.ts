import { cpSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';
import type { RemoteKey, Television, Versions } from './app';
import { InstalledApp } from './installed-app';
import { keepWholeFilms } from './simulated-memory';

const APP = join(import.meta.dirname, '..', '..', '..', '..', 'clients', 'tv-native');
const CRASHED = /unhandled|uncaught|fatal|TypeError|ReferenceError|RangeError|Invariant/i;

const TVS = {
  tizen: { name: 'Samsung TV', bundle: 'index.tizen.hbc', kept: 'data', room: 'trial-samsung' },
  webos: { name: 'LG TV', bundle: 'index.webos.hbc', kept: 'appdata', room: 'trial-lg' },
};

/** The TVs with a simulator, by the name of their system. */
export type SimulatedSystem = keyof typeof TVS;

/** The app of a Samsung or LG package, each version the `res` folder of one, on that maker's
 * simulator. */
export class SimulatedTv extends InstalledApp implements Television {
  readonly name: string;
  readonly freezesAtJumps: boolean;
  private readonly home: string;

  constructor(
    private readonly system: SimulatedSystem,
    versions: Versions,
  ) {
    super(versions);
    const { name, room } = TVS[system];
    this.name = name;
    this.freezesAtJumps = system === 'tizen';
    this.home = join(homedir(), `rn-${system}-simulator`, 'instances', room);
  }

  async reopen(): Promise<void> {
    this.simulator('restart', '--no-logs');
  }

  async press(...keys: readonly RemoteKey[]): Promise<void> {
    for (const key of keys) {
      this.simulator('key', key === 'PlayPause' ? 'Play' : key);
    }
  }

  async picture(file: string): Promise<void> {
    this.simulator('screenshot', '--out', file);
  }

  async trouble(): Promise<string[]> {
    const lines = this.simulator('logs', '-n', '5000').split('\n');
    const crash = this.simulator('crash');
    return [
      ...lines.filter((line) => CRASHED.test(line)),
      ...(crash.includes('has not crashed') ? [] : [crash.trim().slice(0, 1000)]),
    ];
  }

  async close(): Promise<void> {
    this.simulator('stop');
  }

  protected async openNew(resources: string): Promise<void> {
    this.install(resources);
    rmSync(join(this.home, TVS[this.system].kept), { recursive: true, force: true });
    await this.reopen();
  }

  protected async openOver(resources: string): Promise<void> {
    this.install(resources);
    await this.reopen();
  }

  private install(resources: string): void {
    const { bundle } = TVS[this.system];
    this.simulator('run', '--no-logs', '--bundle', join(resources, bundle));
    this.simulator('stop');
    keepWholeFilms(join(this.home, '..', '..'));
    for (const part of ['app.config', 'assets', bundle]) {
      cpSync(join(resources, part), join(this.home, 'app', part), { recursive: true });
    }
  }

  private simulator(...args: readonly string[]): string {
    const instance = ['--instance', TVS[this.system].room];
    const command = ['x', 'rn-tv', this.system, 'simulator', ...args, ...instance];
    return run(process.execPath, command, { cwd: APP });
  }
}
