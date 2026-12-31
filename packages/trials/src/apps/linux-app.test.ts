import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { emptyFolder, fakePrograms } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { LinuxApp } from './linux-app';

quickTime();

const DESK = {
  pulseaudio: 'exec sleep 60',
  Xvfb: 'exec sleep 60',
  'dbus-run-session': 'touch window; echo "TypeError: no film"; exec sleep 60',
  pkill: 'rm -f window',
  import: ':',
  xdotool: `case "$1" in
search) if [ -e window ]; then echo 7; else exit 1; fi ;;
getwindowgeometry) echo "Geometry: 1920x1080" ;;
esac`,
};

let app: LinuxApp;
let asked: () => string[];

beforeEach(async () => {
  asked = fakePrograms(DESK);
  const now = join(emptyFolder(), 'KROMA.AppImage');
  writeFileSync(now, '');
  app = new LinuxApp({ now });
  await app.open();
});

afterEach(() => app.close());

it('opens as large as the screen, in front', () => {
  expect(asked()).toContain('xdotool windowsize 7 1920 1080');
  expect(asked().at(-1)).toBe('xdotool windowfocus 7');
});

it('presses keys and types', async () => {
  await app.press('Enter', 'Back');
  await app.type?.('boats');

  expect(asked().slice(-3)).toEqual([
    'xdotool key Return',
    'xdotool key Escape',
    'xdotool type --delay 40 boats',
  ]);
});

it('makes its window smaller and moves it, then gives it the whole screen', async () => {
  await app.shape('smaller');
  await app.shape('whole');

  expect(
    asked()
      .filter((line) => /windowsize|windowmove/.test(line))
      .slice(-4),
  ).toEqual([
    'xdotool windowsize 7 1280 800',
    'xdotool windowmove 7 200 120',
    'xdotool windowsize 7 1920 1080',
    'xdotool windowmove 7 0 0',
  ]);
});

it('starts again once its window is gone', async () => {
  await app.reopen();

  expect(asked().filter((line) => line.startsWith('dbus-run-session'))).toHaveLength(2);
});

it('keeps the errors the app wrote', async () => {
  await expect(app.trouble()).resolves.toEqual(['TypeError: no film']);
});
