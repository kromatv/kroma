import { cpSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { run } from '../run';
import type { RemoteKey, Television, Versions } from './app';

const APP = join(import.meta.dirname, '..', '..', '..', '..', 'clients', 'tv-native');
const KEYS: Partial<Record<RemoteKey, string>> = { PlayPause: 'Play' };
const CRASHED = /unhandled|uncaught|fatal|TypeError|ReferenceError|RangeError|Invariant/i;

/** The TVs with a simulator, by the name of their system. */
export type SimulatedSystem = 'tizen' | 'webos';

const TVS = {
  tizen: { name: 'Samsung TV', bundle: 'index.tizen.hbc', kept: 'data' },
  webos: { name: 'LG TV', bundle: 'index.webos.hbc', kept: 'appdata' },
};

/** The app of a Samsung or LG package, each version the `res` folder of one, on that maker's
 * simulator. `room` tells one simulated TV from another. */
export function simulatedTv(
  system: SimulatedSystem,
  { now, released }: Versions,
  room: string,
): Television {
  const { name, bundle, kept } = TVS[system];
  const instance = ['--instance', room];
  const home = join(homedir(), `rn-${system}-simulator`, 'instances', room);
  const simulator = async (...args: readonly string[]) =>
    run(process.execPath, ['x', 'rn-tv', system, 'simulator', ...args, ...instance], { cwd: APP });
  const packaged = ['app.config', 'assets', bundle];

  const install = async (resources: string) => {
    await simulator('run', '--no-logs', '--bundle', join(resources, bundle));
    await simulator('stop');
    for (const part of packaged) {
      cpSync(join(resources, part), join(home, 'app', part), { recursive: true });
    }
  };
  const openNew = async (resources: string) => {
    await install(resources);
    rmSync(join(home, kept), { recursive: true, force: true });
    await simulator('restart', '--no-logs');
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    await openNew(older);
    await useIt();
    await install(now);
    await simulator('restart', '--no-logs');
  };

  return {
    name,
    open: () => openNew(now),
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    reopen: async () => {
      await simulator('restart', '--no-logs');
    },
    press: async (...keys) => {
      for (const key of keys) {
        await simulator('key', KEYS[key] ?? key);
      }
    },
    picture: async (file) => {
      await simulator('screenshot', '--out', file);
    },
    trouble: async () => {
      const lines = (await simulator('logs', '-n', '5000')).split('\n');
      const crash = await simulator('crash');
      return [
        ...lines.filter((line) => CRASHED.test(line)),
        ...(crash.includes('has not crashed') ? [] : [crash.trim().slice(0, 1000)]),
      ];
    },
    close: async () => {
      await simulator('stop');
    },
  };
}
