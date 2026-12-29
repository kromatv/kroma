import { describe, expect, it } from 'vitest';
import { clockParts } from './clock-parts';

const figures = (text: string) => ({ text, figures: true });
const words = (text: string) => ({ text, figures: false });

describe('clockParts', () => {
  it.each([
    ['10:38 PM', [figures('10:38'), words('PM')]],
    ['22h38', [figures('22h38')]],
    ['22:38', [figures('22:38')]],
    ['오후 10:38', [words('오후'), figures('10:38')]],
    ['١٠:٣٨ م', [figures('١٠:٣٨'), words('م')]],
  ])('sets the figures of %s apart from the half of the day', (time, parts) => {
    expect(clockParts(time)).toEqual(parts);
  });

  it('has nothing to say of what is not a time', () => {
    expect(clockParts('')).toEqual([]);
  });
});
