import { describe, expect, it } from 'vitest';
import { sameProfile } from './same-profile';

const MIA = { serverUrl: 'https://attic', userId: 'mia' };

describe('two pointers at a profile', () => {
  it('are the same when the server and the person agree', () => {
    expect(sameProfile(MIA, { ...MIA })).toBe(true);
  });

  it.each([{ serverUrl: 'https://cabin' }, { userId: 'leo' }])(
    'are not once %o differs',
    (over) => {
      expect(sameProfile(MIA, { ...MIA, ...over })).toBe(false);
    },
  );
});
