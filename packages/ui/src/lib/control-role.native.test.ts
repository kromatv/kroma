import { describe, expect, it } from 'vitest';
import { hostRole, platformRole } from './control-role';

describe('platformRole on native', () => {
  it('hands Android the nearest role it accepts for an ARIA-only one', () => {
    expect(platformRole('option')).toBe('menuitem');
    expect(platformRole('gridcell')).toBe('button');
    expect(platformRole('menuitemcheckbox')).toBe('checkbox');
    expect(platformRole('menuitemradio')).toBe('radio');
  });

  it('keeps a role React Native already knows', () => {
    expect(platformRole('switch')).toBe('switch');
  });
});

describe('hostRole on native', () => {
  it('states a link as a link, with no anchor to carry it', () => {
    expect(hostRole('link')).toBe('link');
  });
});
