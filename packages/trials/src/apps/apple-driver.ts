import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, openSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { run } from '../run';
import { until } from '../viewers/patience';
import type { AppleSimulator } from './apple-simulator';
import type { Place, Thing } from './phone';
import { type Driver, driverAnswers, openSession } from './webdriver';

const DRIVER = 'http://127.0.0.1:8100';
const DRIVER_MS = 240_000;
const SETTINGS = { waitForIdleTimeout: 0, animationCoolOffTimeout: 0, snapshotMaxDepth: 100 };

interface Seen {
  readonly name?: string | null;
  readonly label?: string | null;
  readonly value?: string | null;
  readonly placeholderValue?: string | null;
  readonly isVisible?: string | null;
  readonly rect: Place;
  readonly children?: readonly Seen[];
}

const Words = z.string().nullish();
const Rect = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });
const SeenNode: z.ZodType<Seen> = z.lazy(() =>
  z.object({
    name: Words,
    label: Words,
    value: Words,
    placeholderValue: Words,
    isVisible: Words,
    rect: Rect,
    children: z.array(SeenNode).optional(),
  }),
);

function thingsOf(node: Seen): Thing[] {
  const names = [node.label, node.value, node.placeholderValue, node.name].flatMap(
    (name) => name || [],
  );
  const own = node.isVisible === '0' ? [] : [...new Set(names)];
  return [
    ...own.map((name) => ({ name, place: node.rect })),
    ...(node.children ?? []).flatMap(thingsOf),
  ];
}

/** What a screen of an iPhone, an iPad or an Apple TV says, from what its driver answers. */
export function thingsSeen(source: unknown): Thing[] {
  return thingsOf(SeenNode.parse(source));
}

function unpacked(archive: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'kroma-trials-driver-'));
  run('tar', ['xzf', archive, '-C', folder]);
  const products = join(folder, 'Products');
  const plan = readdirSync(products).find(
    (name) => name.endsWith('.xctestrun') && !name.startsWith('.'),
  );
  if (plan === undefined) {
    throw new Error(`no test plan in ${archive}`);
  }
  return join(products, plan);
}

/** What presses and reads on a simulated device, and how to stop it. */
export interface AppleDriver extends Driver {
  readonly stop: () => void;
}

/** Starts the driver packed in `archive` on `device`, with what is in front as its app. */
export async function appleDriver(archive: string, device: AppleSimulator): Promise<AppleDriver> {
  const plan = unpacked(archive);
  const log = openSync(join(tmpdir(), `kroma-trials-driver-${device.id}.log`), 'a');
  const child: ChildProcess = spawn(
    'xcodebuild',
    ['test-without-building', '-xctestrun', plan, '-destination', `id=${device.id}`],
    { stdio: ['ignore', log, log] },
  );
  process.once('exit', () => child.kill());
  await until(
    'the driver of the simulator',
    DRIVER_MS,
    async () => (await driverAnswers(DRIVER)) || undefined,
  );
  const session = await openSession(DRIVER, {});
  await session.tell('/appium/settings', { settings: SETTINGS });
  return { ...session, stop: () => child.kill() };
}
