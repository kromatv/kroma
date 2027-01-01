import { beforeEach, expect, it, vi } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { AndroidPhone } from './android-phone';

quickTime();

const PLAY = '<node package="tv.kroma.app" text="Play" bounds="[0,0][100,50]" displayed="true" />';
const HANDS = { server: 'server.apk', runner: 'runner.apk', port: 4040 };

let asked: () => string[];
let phone: AndroidPhone;

function driverUp(isUp: () => boolean, source = () => PLAY): void {
  vi.stubGlobal('fetch', async (url: string) => {
    if (!isUp()) {
      throw new Error('refused');
    }
    return Response.json({ value: url.endsWith('/source') ? source() : { sessionId: 's1' } });
  });
}

beforeEach(() => {
  const all = fakePrograms({ adb: ':' });
  asked = () => all().filter((line) => !line.includes('am instrument'));
  phone = new AndroidPhone({ now: 'new.apk' }, HANDS);
  driverUp(() => true);
});

it('starts the app where the driver and the server are reached', async () => {
  await phone.open();
  await phone.close();

  expect(asked()).toEqual(
    expect.arrayContaining([
      'adb install -g new.apk',
      'adb install -r -g runner.apk',
      'adb reverse tcp:4040 tcp:4040',
    ]),
  );
});

it('starts the driver again once Android stopped it', async () => {
  await phone.things();
  const answers = [false, false, true, true, true, true];
  driverUp(() => answers.shift() ?? true);

  await phone.things();
  await phone.close();

  expect(asked().filter((line) => line === 'adb install -r -g server.apk')).toHaveLength(2);
});

it('draws the page up by the size of the screen', async () => {
  const all = fakePrograms({ adb: 'echo "Physical size: 2560x1600"' });

  await phone.scroll();

  expect(all().at(-1)).toBe('adb shell input swipe 1280 1136 1280 464 400');
});

it('types again when the phone lost letters', async () => {
  const held = ['oats', 'boats'];
  const field = 'class="android.widget.EditText" focused="true"';
  driverUp(
    () => true,
    () => `<node ${field} text="${held.shift()}" />`,
  );
  await phone.things();
  held.unshift('oats');
  const before = asked().length;

  await phone.type('boats');

  expect(asked().slice(before)).toEqual([
    'adb shell input text boats',
    `adb shell input keyevent KEYCODE_MOVE_END${' KEYCODE_DEL'.repeat(4)}`,
    'adb shell input text boats',
  ]);
});

it('taps the middle, types and goes back', async () => {
  await phone.things();
  const before = asked().length;

  await phone.tap({ x: 0, y: 0, width: 101, height: 50 });
  await phone.type('boats');
  await phone.erase(2);
  await phone.back();

  expect(asked().slice(before)).toEqual([
    'adb shell input tap 51 25',
    'adb shell input text boats',
    'adb shell input keyevent KEYCODE_MOVE_END KEYCODE_DEL KEYCODE_DEL',
    'adb shell input keyevent KEYCODE_BACK',
  ]);
});

it('reads the picture of a screen whose driver never answers', async () => {
  const rows = '5\\t1\\t1\\t1\\t1\\t1\\t10\\t20\\t30\\t10\\t95\\t%s\\n';
  const all = fakePrograms({
    adb: ':',
    tesseract: `echo level; printf '${rows}' '&' Password`,
  });
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('/source')
      ? Promise.reject(new DOMException('too late', 'TimeoutError'))
      : Response.json({ value: { sessionId: 's1' } }),
  );

  const things = await phone.things();
  await phone.type('ok');

  const place = { x: 10, y: 20, width: 30, height: 10 };
  expect(things).toEqual([
    { name: '& Password', place },
    { name: 'Password', place },
  ]);
  expect(all().slice(-2)).toEqual(['adb shell input text o', 'adb shell input text k']);
});
