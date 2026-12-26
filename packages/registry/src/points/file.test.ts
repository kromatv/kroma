import { expect, it } from 'vitest';
import { CORE_DEFINER, pointName, splitPoint } from './file';

it.each([
  [CORE_DEFINER, 'network', 'network'],
  ['tv.kroma.torrents', 'download-client', 'tv.kroma.torrents/download-client'],
])('the point of %s called %s is written %s, and read back', (definer, local, name) => {
  expect(pointName(definer, local)).toBe(name);
  expect(splitPoint(name)).toEqual({ definer, local });
});
