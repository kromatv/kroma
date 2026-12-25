import { describe, expect, it } from 'vitest';
import { backHidden } from './console-layout';

describe('the way back of a console page', () => {
  it('is there on a phone, whatever the page', () => {
    expect(backHidden('stack', 'index')).toBeUndefined();
    expect(backHidden('stack', 'users')).toBeUndefined();
  });

  it.each(['users', 'm/[...path]'])('is left to the menu beside %s, which it lists', (route) => {
    const hidden = backHidden('split', route);

    expect(hidden).toMatchObject({ headerBackVisible: false });
    expect(hidden?.headerLeft?.({})).toBeNull();
  });

  it('stays beside the menu over a page under another', () => {
    expect(backHidden('split', 'modules/[id]')).toBeUndefined();
  });
});
