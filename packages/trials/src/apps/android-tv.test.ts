import { expect, it } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { AndroidTv } from './android-tv';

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

it('says yes first to what Android asks over the app', async () => {
  const { tv, asked } = pressing('mCurrentFocus=Window{1 u0 com.android.tv/.AddChannel}');

  await tv.press('Up');

  expect(asked().slice(1)).toEqual([
    'adb shell input keyevent KEYCODE_DPAD_CENTER',
    'adb shell input keyevent KEYCODE_DPAD_UP',
  ]);
});
