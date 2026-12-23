import { describe, expect, it } from 'vitest';
import { shareOf } from './plan';

describe('shareOf', () => {
  it('says where a machine is in the picture, for the name under it', () => {
    const shares = (['disks', 'laptop', 'small'] as const).map(shareOf);

    expect(shares).toEqual([18, 50, 81.43].map((share) => expect.closeTo(share, 2)));
  });
});
