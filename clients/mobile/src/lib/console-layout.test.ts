import { describe, expect, it } from 'vitest';
import { backHidden } from './console-layout';

describe('the way back of a console page', () => {
  it('is there on a phone, whatever the page', () => {
    expect(backHidden('stack', 'index')).toBeUndefined();
    expect(backHidden('stack', 'users')).toBeUndefined();
  });

  it('is left to the menu beside the pages it lists', () => {
    expect(backHidden('split', 'users')).toMatchObject({ headerBackVisible: false });
    expect(backHidden('split', 'm/[...path]')).toMatchObject({ headerBackVisible: false });
    expect(backHidden('split', 'modules/[id]')).toBeUndefined();
  });
});
