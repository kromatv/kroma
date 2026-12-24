import { describe, expect, it } from 'vitest';
import { hasWayBack } from './console-layout';

describe('the way back of a console page', () => {
  it('is there on a phone, whatever the page', () => {
    expect(hasWayBack('stack', 'index')).toBe(true);
    expect(hasWayBack('stack', 'users')).toBe(true);
  });

  it('is left to the menu beside the pages it lists', () => {
    expect(hasWayBack('split', 'users')).toBe(false);
    expect(hasWayBack('split', 'm/[...path]')).toBe(false);
    expect(hasWayBack('split', 'modules/[id]')).toBe(true);
  });
});
