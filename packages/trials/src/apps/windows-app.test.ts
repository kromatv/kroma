import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { emptyFolder, fakePrograms } from '../programs.fixture';
import { WindowsApp } from './windows-app';

let shared: string;
let app: WindowsApp;
let setup: string;

function windowsAnswering(answers: string): void {
  fakePrograms({
    wslpath: 'echo "C:/$(basename "$2")"',
    'powershell.exe': `while IFS='	' read -r verb rest; do
echo "$verb $rest" >> "${join(shared, 'asked')}"
case "$verb" in ${answers} *) printf 'ok\\t\\n' ;; esac
done`,
  });
}

const asked = () => readFileSync(join(shared, 'asked'), 'utf8').trim().split('\n');

beforeEach(() => {
  shared = emptyFolder();
  setup = join(emptyFolder(), 'KROMA setup.exe');
  writeFileSync(setup, 'installer');
  app = new WindowsApp({ now: setup }, shared);
});

afterEach(() => app.close());

it('is new on a Windows that forgot it', async () => {
  windowsAnswering('');

  await app.open();

  expect(asked().map((line) => line.trim())).toEqual(['forget', 'install C:/setup.exe', 'open']);
  expect(readFileSync(join(shared, 'setup.exe'), 'utf8')).toBe('installer');
});

it('presses the keys of a keyboard', async () => {
  windowsAnswering('');

  await app.press('Enter', 'Back');

  expect(asked()).toEqual(['press 13', 'press 27']);
});

it('makes its window smaller, then large again', async () => {
  windowsAnswering('');

  await app.shape('smaller');
  await app.shape('whole');

  expect(asked()).toEqual(['shape smaller', 'shape whole']);
});

it('takes a picture out of Windows', async () => {
  windowsAnswering('');
  writeFileSync(join(shared, 'screen.png'), 'picture');
  const file = join(emptyFolder(), 'home.png');

  await app.picture(file);

  expect(existsSync(file)).toBe(true);
});

it('keeps the crashes Windows knows of and the errors the app wrote', async () => {
  windowsAnswering("crashes) printf 'ok\\tkroma.exe crashed\\n' ;;");
  writeFileSync(join(shared, 'app.log'), 'hello\nTypeError: no film\n');

  await expect(app.trouble()).resolves.toEqual(['TypeError: no film', 'kroma.exe crashed']);
});

it('says what Windows refused', async () => {
  windowsAnswering("press) printf 'error\\tno window\\n' ;;");

  await expect(app.press('Up')).rejects.toThrow('Windows: no window');
});
