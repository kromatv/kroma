import { type ChildProcess, spawn } from 'node:child_process';
import { z } from 'zod';
import { until } from '../viewers/patience';
import { adb, androidDevice } from './adb';
import type { Versions } from './app';
import type { Phone, Place, Thing } from './phone';
import { type Driver, driverAnswers, openSession } from './webdriver';

const DRIVER = 'http://127.0.0.1:6790';
const DRIVER_MS = 60_000;
const INSTRUMENT = 'io.appium.uiautomator2.server.test/androidx.test.runner.AndroidJUnitRunner';
const NODE = /<[\w.$]+ ([^>]*?)\/?>/g;
const SETTINGS = {
  waitForIdleTimeout: 0,
  waitForSelectorTimeout: 0,
  allowInvisibleElements: false,
};
const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&apos;', "'"],
]);

/** The two files of the driver that reads the screen of an Android device. */
export interface AndroidDriver {
  readonly server: string;
  readonly runner: string;
}

function attribute(node: string, name: string): string {
  const [, value = ''] = new RegExp(`\\b${name}="([^"]*)"`).exec(node) ?? [];
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&\w+;/g, (entity) => ENTITIES.get(entity) ?? entity);
}

function placeOf(node: string): Place {
  const [left = 0, top = 0, right = 0, bottom = 0] = (
    attribute(node, 'bounds').match(/-?\d+/g) ?? []
  ).map(Number);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** What a screen of Android says, from the XML its driver writes. */
export function thingsIn(source: string): Thing[] {
  return [...source.matchAll(NODE)].flatMap(([, node = '']) => {
    const names = ['text', 'content-desc', 'hint'].map((name) => attribute(node, name));
    return [...new Set(names)].flatMap((name) =>
      name === '' ? [] : [{ name, place: placeOf(node) }],
    );
  });
}

async function startDriver({ server, runner }: AndroidDriver): Promise<ChildProcess> {
  adb('install', '-r', '-g', server);
  adb('install', '-r', '-g', runner);
  adb('forward', 'tcp:6790', 'tcp:6790');
  const child = spawn('adb', ['shell', 'am', 'instrument', '-w', INSTRUMENT], { stdio: 'ignore' });
  await until(
    'the driver of the phone',
    DRIVER_MS,
    async () => (await driverAnswers(DRIVER)) || undefined,
  );
  return child;
}

/** The Android app, on the device plugged in, for a server on `port` of this computer. */
export function androidPhone(
  { now, released }: Versions,
  port: number,
  driver: AndroidDriver,
): Phone {
  const device = androidDevice();
  let running: ChildProcess | undefined;
  let session: Driver | undefined;
  const eyes = async () => {
    if (session === undefined || !(await driverAnswers(DRIVER))) {
      running?.kill();
      running = await startDriver(driver);
      session = await openSession(DRIVER, { platformName: 'Android' });
      await session.tell('/appium/settings', { settings: SETTINGS });
      device.bringBack(port);
    }
    return session;
  };
  const openNew = async (apk: string) => {
    device.install(apk);
    await eyes();
    device.launch('LAUNCHER');
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    await openNew(older);
    await useIt();
    device.replace(now);
    device.launch('LAUNCHER');
  };
  return {
    name: 'Android phone',
    computer: 'localhost',
    open: () => openNew(now),
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    reopen: async () => {
      device.close();
      device.launch('LAUNCHER');
    },
    things: async () => thingsIn(z.string().parse(await (await eyes()).ask('/source'))),
    tap: async ({ x, y, width, height }) => {
      device.shell(
        'input',
        'tap',
        String(Math.round(x + width / 2)),
        String(Math.round(y + height / 2)),
      );
    },
    scroll: async () => {
      device.shell('input', 'swipe', '540', '1700', '540', '700', '400');
    },
    type: async (text) => {
      const [, erased = '', words = '', enter = ''] = /^(\x08*)([^\n]*)(\n?)$/.exec(text) ?? [];
      if (erased !== '') {
        device.shell(
          'input',
          'keyevent',
          'KEYCODE_MOVE_END',
          ...Array.from(erased, () => 'KEYCODE_DEL'),
        );
      }
      if (words !== '') {
        device.shell('input', 'text', words);
      }
      if (enter !== '') {
        device.shell('input', 'keyevent', 'KEYCODE_ENTER');
      }
    },
    follow: async (link) => {
      device.shell(
        'am',
        'start',
        '-W',
        '-a',
        'android.intent.action.VIEW',
        '-d',
        link,
        'tv.kroma.app',
      );
    },
    back: async () => {
      device.shell('input', 'keyevent', 'KEYCODE_BACK');
    },
    picture: async (file) => device.picture(file),
    trouble: async () => device.trouble(),
    close: async () => {
      device.close();
      running?.kill();
    },
  };
}
