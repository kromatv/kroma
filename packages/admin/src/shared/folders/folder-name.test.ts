import { expect, it } from 'vitest';
import { folderName } from '#admin/shared/folders/folder-name';

it.each([
  ['/volume1/video/Films', 'Films'],
  ['D:\\Media\\Series\\', 'Series'],
  ['/', '/'],
])('names %j %j', (path, name) => {
  expect(folderName(path)).toBe(name);
});
