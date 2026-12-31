import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyHome } from '../home.fixture';
import { quickTime } from '../quick-time.fixture';
import { run } from '../run';
import { MacApp } from './mac-app';

vi.mock('../run', () => ({ run: vi.fn<typeof run>() }));
vi.mock('node:child_process', () => ({ spawnSync: vi.fn() }));

quickTime();

const SAID = join(tmpdir(), 'kroma-desktop-said.txt');
const asked = () =>
  vi.mocked(run).mock.calls.map(([program, args]) => [program, ...args].join(' '));
const newApp = () => new MacApp({ now: 'KROMA.dmg' });

beforeEach(() => {
  writeFileSync(SAID, '');
  vi.mocked(run)
    .mockReset()
    .mockImplementation((_program, args) => {
      return args.some((words) => words.includes('bounds')) ? '0, 0, 1920, 1080\n' : 'KROMA\n';
    });
});

it('is new on a Mac that forgot it, as large as the screen', async () => {
  const kept = join(await emptyHome(), 'Library', 'Caches', 'tv.kroma.desktop');
  mkdirSync(kept, { recursive: true });

  await newApp().open();

  expect(existsSync(kept)).toBe(false);
  expect(asked()).toContain(`open --stderr ${SAID} -a /Applications/KROMA.app`);
  expect(asked().at(-1)).toContain('to {1920, 1080}');
});

it('waits for its window', async () => {
  let looks = 0;
  vi.mocked(run).mockImplementation((_program, args) => {
    if (args.some((words) => words.includes('name of window 1')) && ++looks < 3) {
      throw new Error('no window');
    }
    return 'KROMA';
  });

  await newApp().reopen();

  expect(looks).toBe(3);
});

it('presses the keys of a keyboard', async () => {
  await newApp().press('Enter');

  expect(asked()).toEqual(['osascript -e tell application "System Events" to key code 36']);
});

it('makes its window smaller and moves it', async () => {
  await newApp().shape('smaller');

  expect(asked().map((line) => line.slice(line.indexOf(' to ', 55)))).toEqual([
    ' to {100, 80}',
    ' to {1000, 640}',
  ]);
});

it('knows a Mac that cannot draw a film from an app that fails', async () => {
  const app = newApp();
  expect(app.filmUnseen()).toBeUndefined();

  writeFileSync(SAID, 'render setup failed (rc=-2)\nsound failed\nhello');

  expect(app.filmUnseen()).toContain('no graphics card');
  await expect(app.trouble()).resolves.toEqual(['sound failed']);
});
