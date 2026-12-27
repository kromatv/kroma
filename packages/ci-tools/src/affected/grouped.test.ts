import { expect, it } from 'vitest';
import { grouped } from './grouped';

it('gathers the values of each key, once each and in the order they came', () => {
  const groups = grouped([
    ['a', '1'],
    ['b', '2'],
    ['a', '3'],
    ['a', '1'],
  ]);

  expect([...groups]).toEqual([
    ['a', new Set(['1', '3'])],
    ['b', new Set(['2'])],
  ]);
});
