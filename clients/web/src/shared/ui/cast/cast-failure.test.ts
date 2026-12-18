import { describe, expect, it } from 'vitest';
import { isTold } from './cast-failure';

describe('which failed casts a toast tells', () => {
  it('tells a television that could not be reached', () => {
    expect(isTold('cast.gone')).toBe(true);
    expect(isTold('cast.failed')).toBe(true);
  });

  it('says nothing of a chooser the person closed', () => {
    expect(isTold('cast.notChosen')).toBe(false);
  });

  it('says nothing when the cast went through', () => {
    expect(isTold(null)).toBe(false);
  });
});
