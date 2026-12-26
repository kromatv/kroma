import { afterEach, expect, it, vi } from 'vitest';
import { style } from './style';

const tty = process.stdout.isTTY;

afterEach(() => {
  process.stdout.isTTY = tty;
});

it.each([
  ['colours a word on a terminal', { isTTY: true, noColor: '' }, '\x1b[31mno\x1b[0m'],
  ['leaves it plain where NO_COLOR asks for it', { isTTY: true, noColor: '1' }, 'no'],
  ['leaves it plain in a pipe', { isTTY: false, noColor: '' }, 'no'],
])('%s', (_, on, shown) => {
  process.stdout.isTTY = on.isTTY;
  vi.stubEnv('NO_COLOR', on.noColor);

  expect(style.red('no')).toBe(shown);
});
