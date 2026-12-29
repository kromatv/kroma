import { describe, expect, it } from 'vitest';
import { homeLayouts, isShaped, SHAPED_LAYOUTS } from './shaped-layouts';

describe('isShaped', () => {
  it('knows the layouts with a shape of their own, and no other', () => {
    expect(SHAPED_LAYOUTS.every(isShaped)).toBe(true);
    expect(isShaped('ranked')).toBe(false);
  });
});

describe('homeLayouts', () => {
  it('asks for what the client always drew while the account has no new layouts', () => {
    expect(homeLayouts(['hero', 'collection'], undefined)).toEqual(['hero', 'collection']);
    expect(homeLayouts(['hero'], { newLayouts: false })).toEqual(['hero']);
  });

  it('adds every shaped layout, each once, for an account that has them', () => {
    const asked = homeLayouts(['hero', 'collection'], { newLayouts: true });

    expect(asked).toEqual(['hero', ...SHAPED_LAYOUTS]);
  });
});
