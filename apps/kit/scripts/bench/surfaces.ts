import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lanIp } from '@kromatv/bundler/shell-parts';
import { type Browser, chromium } from 'playwright';
import type { BenchReport } from '../../src/bench/report';
import type { Ask, Stand } from './stand';

/** An open stand, and the port it listens on. */
export interface Venue {
  readonly stand: Stand;
  readonly port: number;
}

/** Something the bench runs on. `built` says whether it runs a build of this
 *  repository or an app that is already installed. */
export interface Surface {
  readonly name: string;
  readonly about: string;
  readonly built: boolean;
  /** How many times slower than this computer the device it stands in for is,
   *  and 1 where it is the device. */
  readonly slower: number;
  readonly run: (venue: Venue, ask: Ask) => Promise<BenchReport>;
}

const CHROMIUM = process.env.CHROMIUM_PATH;

let browser: Promise<Browser> | undefined;

/** The Chromium the pages open in, started once. */
export const openBrowser = () => {
  browser ??= chromium.launch({
    args: ['--js-flags=--expose-gc'],
    ...(CHROMIUM ? { executablePath: CHROMIUM } : null),
  });
  return browser;
};

/** Closes what the surfaces opened. */
export async function closeSurfaces(): Promise<void> {
  await (await browser)?.close();
}

const inWindow =
  (width: number, height: number): Surface['run'] =>
  async ({ stand, port }, ask) => {
    const page = await (await openBrowser()).newPage({ viewport: { width, height } });
    const report = stand.measure(ask);
    await page.goto(`http://localhost:${port}/`);
    const read = await report;
    await page.close();
    return read;
  };

let told = false;

const anyBrowser: Surface['run'] = ({ stand, port }, ask) => {
  if (!told) {
    console.error(
      `Open http://${lanIp() ?? 'localhost'}:${port}/ on the device, and keep it on screen.`,
    );
    told = true;
  }
  return stand.measure(ask);
};

const run = promisify(execFile);

const adb = (...args: string[]) => run('adb', args);

const android: Surface['run'] = async ({ stand, port }, { only }) => {
  const query = new URLSearchParams({ to: `http://localhost:${port}/report`, only });
  await adb('reverse', `tcp:${port}`, `tcp:${port}`);
  const report = stand.measure({ build: 0, only });
  await adb(
    'shell',
    `am start -S -W -a android.intent.action.VIEW -d 'kroma-kit://bench?${query}' tv.kroma.kit`,
  );
  return report;
};

export const SURFACES: readonly Surface[] = [
  {
    name: 'desktop',
    about: 'a 1440x900 window',
    built: true,
    slower: 1,
    run: inWindow(1440, 900),
  },
  {
    name: 'phone',
    about: 'a 390x844 window, times counted four times',
    built: true,
    slower: 4,
    run: inWindow(390, 844),
  },
  {
    name: 'tv',
    about: 'a 1920x1080 window, times counted six times',
    built: true,
    slower: 6,
    run: inWindow(1920, 1080),
  },
  {
    name: 'browser',
    about: 'the browser of a phone, a tablet or a television, at the address printed',
    built: true,
    slower: 1,
    run: anyBrowser,
  },
  {
    name: 'android',
    about: 'the KROMA Kit app on the phone or television adb is connected to',
    built: false,
    slower: 1,
    run: android,
  },
];
