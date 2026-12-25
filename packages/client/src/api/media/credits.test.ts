import { describe, expect, it } from 'vitest';
import { metadata } from '../../media.fixture';

describe('Metadata', () => {
  it('reads the rating a reader is shown, with its country and whether it was borrowed', () => {
    const meta = metadata({
      certification: 'R',
      ageRating: { label: 'R', country: 'US', borrowed: true },
    });

    expect(meta.ageRating).toEqual({ label: 'R', country: 'US', borrowed: true });
  });

  it('reads a title stored before ratings were kept per country as having none', () => {
    const meta = metadata({ certification: '12' });

    expect(meta.ageRating).toBeUndefined();
    expect(meta.certification).toBe('12');
  });
});
