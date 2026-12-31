import { expect, it } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { AndroidDevice, adb } from './adb';

it('waits for a device that went away, and asks again', () => {
  const asked = fakePrograms({
    adb: `[ "$1" = reconnect ] && touch back
[ -e back ] || { echo "error: device offline" >&2; exit 1; }
echo there`,
  });

  expect(adb('get-state')).toBe('there\n');
  expect(asked()).toEqual([
    'adb get-state',
    'adb reconnect offline',
    'adb wait-for-device',
    'adb get-state',
  ]);
});

it('does not ask twice what the device refuses', () => {
  const asked = fakePrograms({ adb: 'echo "no such package" >&2; exit 1' });

  expect(() => adb('uninstall', 'x')).toThrow('no such package');
  expect(asked()).toHaveLength(1);
});

it('takes the app off before it is new again', () => {
  const asked = fakePrograms({ adb: '[ "$3" = list ] && echo package:tv.kroma.app; true' });

  new AndroidDevice().install('new.apk');

  expect(asked()).toContain('adb uninstall tv.kroma.app');
  expect(asked().at(-2)).toBe('adb install -g new.apk');
});

it('keeps the whole crash of the app, and the errors of its code', () => {
  fakePrograms({
    adb: `if [ "$3" = crash ]; then printf 'FATAL EXCEPTION: main\\nProcess: tv.kroma.app\\n  at Film.open'
else printf 'I hello\\nE ReactNativeJS: TypeError: no film'; fi`,
  });

  expect(new AndroidDevice().trouble()).toEqual([
    'FATAL EXCEPTION: main',
    'Process: tv.kroma.app',
    '  at Film.open',
    'E ReactNativeJS: TypeError: no film',
  ]);
});

it('leaves the crash of another app alone', () => {
  fakePrograms({ adb: 'if [ "$3" = crash ]; then echo "Process: com.other"; fi' });

  expect(new AndroidDevice().trouble()).toEqual([]);
});
