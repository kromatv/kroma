import { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { whoWatches } from './who-watches';

const said = (key: string, params?: object) => `${key} ${JSON.stringify(params)}`;

const people = (...names: string[]): Watcher[] =>
  names.map((name) => ({ userId: UserId.parse(`u-${name}`), name }));

describe('whoWatches', () => {
  it.each([
    [['Ana'], 'together.whoWatches.one {"name":"Ana"}'],
    [['Ana', 'Leo'], 'together.whoWatches.two {"first":"Ana","second":"Leo"}'],
    [['Ana', 'Leo', 'Mia'], 'together.whoWatches.more {"name":"Ana","count":2}'],
  ])('names %j', (names, line) => {
    expect(whoWatches(said, people(...names))).toBe(line);
  });

  it('is empty for nobody', () => {
    expect(whoWatches(said, [])).toBe('');
  });
});
