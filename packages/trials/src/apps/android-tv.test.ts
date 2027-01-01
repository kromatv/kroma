import { expect, it } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { AndroidTv } from './android-tv';

quickTime();

function pressing(front: string) {
  const asked = fakePrograms({ adb: `case "$*" in *dumpsys*) echo "${front}" ;; esac` });
  return { tv: new AndroidTv({ now: 'new.apk' }, 4040), asked };
}

it('presses the buttons of a remote', async () => {
  const { tv, asked } = pressing('mCurrentFocus=Window{1 u0 tv.kroma.app/.MainActivity}');

  await tv.press('Up', 'PlayPause');

  expect(asked().slice(1)).toEqual([
    'adb shell input keyevent KEYCODE_DPAD_UP',
    'adb shell input keyevent KEYCODE_MEDIA_PLAY_PAUSE',
  ]);
});

it('says yes once to the question Android lays over the app', async () => {
  const fronts = ['tv.kroma.app/.MainActivity', 'com.android.tv/.AddChannelActivity'];
  const asked = fakePrograms({
    adb: `case "$*" in *dumpsys*) [ -e answered ] && echo ${fronts[0]} || echo ${fronts[1]} ;; *) touch answered ;; esac`,
  });
  const tv = new AndroidTv({ now: 'new.apk' }, 4040);

  await tv.press('Up');

  expect(asked().filter((line) => line.includes('keyevent'))).toEqual([
    'adb shell input keyevent KEYCODE_DPAD_CENTER',
    'adb shell input keyevent KEYCODE_DPAD_UP',
  ]);
});

it('leaves alone the home of the television, on the way to the app', async () => {
  const { tv, asked } = pressing('mCurrentFocus=Window{1 u0 com.android.tvlauncher/.MainActivity}');

  await tv.agree();

  expect(asked().filter((line) => line.includes('keyevent'))).toEqual([]);
});

it('holds a button longer on an older version, which misses a quick one', async () => {
  const { asked } = pressing('tv.kroma.app/.MainActivity');
  const tv = new AndroidTv({ now: 'new.apk', released: 'old.apk' }, 4040);

  await tv.update?.(() => tv.press('Up'));
  await tv.press('Down');

  expect(asked().filter((line) => line.includes('keyevent'))).toEqual([
    'adb shell input keyevent --duration 150 KEYCODE_DPAD_UP',
    'adb shell input keyevent KEYCODE_DPAD_DOWN',
  ]);
});
