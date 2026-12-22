import { describe, expect, it } from 'vitest';
import { waitingIn } from './contribution-facts';

describe('waitingIn', () => {
  it.each([
    [{ drafts: 2, proposed: 0 }, '2 changes not sent'],
    [{ drafts: 0, proposed: 1 }, '1 change waiting for review'],
    [{ drafts: 1, proposed: 2 }, '1 change not sent · 2 changes waiting for review'],
    [{ drafts: 0, proposed: 0 }, 'Nothing waiting'],
  ])('says of %o: %s', (contribution, said) => {
    expect(waitingIn(contribution)).toBe(said);
  });
});
