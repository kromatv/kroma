import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { run } from '../run';

const APP = 'tv.kroma.app';
const BOOTS_MS = 420_000;
const REPORTS = join(homedir(), 'Library', 'Logs', 'DiagnosticReports');
const FAILED = /Unhandled JS Exception|TypeError|ReferenceError|RangeError|Invariant Violation/;
const SAID =
  'process == "KROMA" AND (eventMessage CONTAINS "Exception" OR eventMessage CONTAINS "Error")';

const Listed = z.object({
  runtimes: z.array(
    z.object({
      identifier: z.string(),
      name: z.string(),
      isAvailable: z.boolean(),
      supportedDeviceTypes: z.array(z.object({ identifier: z.string(), name: z.string() })),
    }),
  ),
});

/** Which of Apple's devices to stand in for. */
export interface AppleDevice {
  readonly system: 'iOS' | 'tvOS';
  /** The name of the model; the newest that fits is taken. */
  readonly model: RegExp;
}

/** One of Apple's devices, simulated on this Mac, and KROMA on it. */
export interface AppleSimulator {
  readonly id: string;
  /** Puts the app on a device that never had it. */
  readonly install: (app: string) => void;
  readonly launch: () => void;
  readonly close: () => void;
  readonly follow: (link: string) => void;
  readonly picture: (file: string) => void;
  readonly trouble: () => string[];
  /** Turns the device off and forgets it. */
  readonly forget: () => void;
}

function simctl(...args: readonly string[]): string {
  return run('xcrun', ['simctl', ...args], { longestMs: BOOTS_MS });
}

function created({ system, model }: AppleDevice): string {
  const { runtimes } = Listed.parse(JSON.parse(simctl('list', 'runtimes', '-j')));
  const [runtime, type] =
    runtimes
      .filter(({ name, isAvailable }) => isAvailable && name.startsWith(system))
      .flatMap(({ identifier, supportedDeviceTypes }) =>
        supportedDeviceTypes
          .filter(({ name }) => model.test(name))
          .map(({ identifier: device }) => [identifier, device] as const),
      )
      .at(-1) ?? [];
  if (runtime === undefined || type === undefined) {
    throw new Error(`no ${system} simulator for ${String(model)} on this Mac`);
  }
  return simctl('create', 'KROMA trial', type, runtime).trim();
}

function crashesSince(start: number): string[] {
  return readdirSync(REPORTS)
    .filter((name) => name.startsWith('KROMA') && name.endsWith('.ips'))
    .map((name) => join(REPORTS, name))
    .filter((file) => statSync(file).mtimeMs > start)
    .map((file) => readFileSync(file, 'utf8').slice(0, 1000));
}

/** Creates a device and turns it on, which takes a minute or two. */
export function appleSimulator(device: AppleDevice): AppleSimulator {
  const id = created(device);
  const start = Date.now();
  simctl('boot', id);
  simctl('bootstatus', id, '-b');
  return {
    id,
    install: (app) => {
      simctl('install', id, app);
    },
    launch: () => {
      simctl('launch', id, APP);
    },
    close: () => {
      spawnSync('xcrun', ['simctl', 'terminate', id, APP]);
    },
    follow: (link) => {
      simctl('openurl', id, link);
    },
    picture: (file) => {
      simctl('io', id, 'screenshot', file);
    },
    trouble: () => {
      const minutes = `${Math.ceil((Date.now() - start) / 60_000)}m`;
      const said = simctl(
        'spawn',
        id,
        'log',
        'show',
        '--style',
        'compact',
        '--last',
        minutes,
        '--predicate',
        SAID,
      );
      return [...crashesSince(start), ...said.split('\n').filter((line) => FAILED.test(line))];
    },
    forget: () => {
      simctl('shutdown', id);
      simctl('delete', id);
    },
  };
}
