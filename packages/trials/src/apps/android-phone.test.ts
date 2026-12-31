import { beforeEach, expect, it, vi } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { AndroidPhone } from './android-phone';

quickTime();

const PLAY = '<node package="tv.kroma.app" text="Play" bounds="[0,0][100,50]" displayed="true" />';
const HANDS = { server: 'server.apk', runner: 'runner.apk', port: 4040 };

let asked: () => string[];
let phone: AndroidPhone;

function driverUp(isUp: () => boolean): void {
  vi.stubGlobal('fetch', async (url: string) => {
    if (!isUp()) {
      throw new Error('refused');
    }
    return Response.json({ value: url.endsWith('/source') ? PLAY : { sessionId: 's1' } });
  });
}

beforeEach(() => {
  asked = fakePrograms({ adb: ':' });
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

it('taps the middle, types and goes back', async () => {
  await phone.tap({ x: 0, y: 0, width: 101, height: 50 });
  await phone.type('boats');
  await phone.erase(2);
  await phone.back();

  expect(asked()).toEqual([
    'adb shell input tap 51 25',
    'adb shell input text boats',
    'adb shell input keyevent KEYCODE_MOVE_END KEYCODE_DEL KEYCODE_DEL',
    'adb shell input keyevent KEYCODE_BACK',
  ]);
});
