import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyFolder, fakePrograms } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { AppleHandheld } from './apple-handheld';

quickTime();

const button = (label: string, x: number) => ({
  type: 'Button',
  label,
  rect: { x, y: 0, width: 100, height: 40 },
});
const screenWith = (...children: readonly ReturnType<typeof button>[]) => ({
  label: 'KROMA',
  rect: { x: 0, y: 0, width: 1000, height: 800 },
  children,
});
const LISTED = {
  runtimes: [
    {
      identifier: 'ios',
      name: 'iOS 27.0',
      isAvailable: true,
      supportedDeviceTypes: [
        { identifier: 'phone', name: 'iPhone 17 Pro' },
        { identifier: 'pad', name: 'iPad Pro 11-inch' },
      ],
    },
  ],
};

let told: string[];
let driver: string;
let screen: ReturnType<typeof screenWith>;

beforeEach(() => {
  told = [];
  screen = screenWith();
  const folder = emptyFolder();
  mkdirSync(join(folder, 'Products'));
  writeFileSync(join(folder, 'Products', 'Driver.xctestrun'), '');
  driver = join(emptyFolder(), 'driver.tgz');
  fakePrograms({
    xcrun: `case "$2" in list) echo '${JSON.stringify(LISTED)}' ;; create) echo device-1 ;; esac`,
    xcodebuild: 'exec sleep 60',
    tar: `cp -r "${folder}/Products" "$4"`,
  });
  vi.stubGlobal('fetch', async (url: string, how?: { body?: string }) => {
    const path = url.replace(/^.*\/session\/s1/, '');
    told.push(`${path} ${how?.body ?? ''}`.trim());
    return Response.json({ value: path.startsWith('/source') ? screen : { sessionId: 's1' } });
  });
});

it('lies on its side when it is an iPad', async () => {
  const pad = new AppleHandheld({ app: 'KROMA.app', driver }, 'ipad');

  await pad.open();
  await pad.close();

  expect(told.at(-1)).toBe('/orientation {"orientation":"LANDSCAPE"}');
});

it('taps, types and slides on the size of its screen', async () => {
  const phone = new AppleHandheld({ app: 'KROMA.app', driver }, 'iphone');
  await phone.open();
  told = [];

  await phone.tap({ x: 10, y: 20, width: 20, height: 20 });
  await phone.type('ok');
  await phone.back();
  await phone.close();

  expect(told).toEqual([
    '/wda/tap {"x":20,"y":30}',
    '/wda/keys {"value":["o","k"],"frequency":8}',
    '/source?format=json',
    '/wda/dragfromtoforduration {"fromX":1,"fromY":400,"toX":300,"toY":400,"duration":0.05}',
  ]);
});

it('sees on an iPad only what it can press, and goes down by short steps', async () => {
  const pad = new AppleHandheld({ app: 'KROMA.app', driver }, 'ipad');
  await pad.open();
  const cut = { ...button('Subtitles', 0), rect: { x: 0, y: 760, width: 100, height: 60 } };
  screen = screenWith(button('Audio track', 0), cut);

  const names = (await pad.things()).map(({ name }) => name);
  await pad.scroll();
  await pad.close();

  expect(names).toEqual(['KROMA', 'Audio track']);
  expect(told.at(-1)).toContain('"fromY":600,"toX":500,"toY":440');
});

it('says yes when the system asks before it opens a link', async () => {
  const pad = new AppleHandheld({ app: 'KROMA.app', driver }, 'ipad');
  await pad.open();
  screen = screenWith(button('Cancel', 0), button('Open', 200));
  await pad.follow('kroma://settings');
  expect(told.at(-1)).toBe('/source?format=json');

  screen = screenWith(button('Open in “KROMA”?', 0), button('Open', 200));
  await pad.follow('kroma://settings');
  await pad.close();

  expect(told.at(-2)).toBe('/alert/accept {"name":"Open"}');
});

it('keeps no password when the system offers to', async () => {
  const phone = new AppleHandheld({ app: 'KROMA.app', driver }, 'iphone');
  await phone.open();
  screen = screenWith(button('Save Password?', 0), button('Not Now', 200));
  await phone.things();
  await phone.close();

  expect(told.at(-2)).toBe('/wda/tap {"x":250,"y":20}');
});

it('refuses a driver without a test plan', async () => {
  fakePrograms({ tar: 'mkdir "$4/Products"' });

  await expect(new AppleHandheld({ app: 'KROMA.app', driver }, 'iphone').open()).rejects.toThrow(
    `no test plan in ${driver}`,
  );
});

it('says that it is not open yet', async () => {
  const phone = new AppleHandheld({ app: 'KROMA.app', driver }, 'iphone');

  await expect(phone.things()).rejects.toThrow('iPhone is not open yet');
});
