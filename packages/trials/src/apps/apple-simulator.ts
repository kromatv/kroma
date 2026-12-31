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

/** One of Apple's devices, simulated on this Mac, and KROMA on it. To create one turns it on, which
 * takes a minute or two. */
export class AppleSimulator {
  readonly id: string;
  private readonly start = Date.now();

  constructor(device: AppleDevice) {
    this.id = created(device);
    simctl('boot', this.id);
    simctl('bootstatus', this.id, '-b');
  }

  install(app: string): void {
    simctl('install', this.id, app);
  }

  launch(): void {
    simctl('launch', this.id, APP);
  }

  close(): void {
    spawnSync('xcrun', ['simctl', 'terminate', this.id, APP]);
  }

  follow(link: string): void {
    simctl('openurl', this.id, link);
  }

  picture(file: string): void {
    simctl('io', this.id, 'screenshot', file);
  }

  trouble(): string[] {
    const minutes = `${Math.ceil((Date.now() - this.start) / 60_000)}m`;
    const wanted = ['--style', 'compact', '--last', minutes, '--predicate', SAID];
    const said = simctl('spawn', this.id, 'log', 'show', ...wanted);
    return [...crashesSince(this.start), ...said.split('\n').filter((line) => FAILED.test(line))];
  }

  /** Turns the device off and forgets it. */
  forget(): void {
    simctl('shutdown', this.id);
    simctl('delete', this.id);
  }
}
