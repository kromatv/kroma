import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ICON_MAX_BYTES } from '@kromatv/registry';
import { beforeEach, expect, it } from 'vitest';
import { iconPath, readIconFile, writeIconFile } from './icon-file';

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-icon-file-'));
});

it('reads nothing in a module without an icon, then what was written', () => {
  const before = readIconFile(dir);
  writeIconFile(dir, '<svg></svg>');

  expect(before).toBeNull();
  expect(readIconFile(dir)).toBe('<svg></svg>');
  expect(readdirSync(dir)).toEqual(['icon.svg']);
});

it('writes an icon as large as a registry lists', () => {
  const svg = '<svg></svg>'.padEnd(ICON_MAX_BYTES, ' ');

  writeIconFile(dir, svg);

  expect(readIconFile(dir)).toBe(svg);
});

it.each([
  [`<svg>${'é'.repeat(40_000)}</svg>`, 'over 64 KB'],
  ['<svg><script/></svg>', 'a script or a picture from elsewhere'],
])('keeps the icon there was over %.20s', (svg, reason) => {
  writeIconFile(dir, '<svg></svg>');

  expect(() => writeIconFile(dir, svg)).toThrow(reason);
  expect(readFileSync(iconPath(dir), 'utf8')).toBe('<svg></svg>');
});
