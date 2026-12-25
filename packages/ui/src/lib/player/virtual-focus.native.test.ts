import { describe, expect, it } from 'vitest';
import { UNFOCUSABLE } from '#ui/lib/focus/focus-types';
import { VIRTUAL_FOCUS as NATIVE } from './virtual-focus';
import { VIRTUAL_FOCUS as WEB } from './virtual-focus.web';

describe('VIRTUAL_FOCUS on native', () => {
  it('sets BOTH keys react-native-tvos gates on, and sets them false', () => {
    expect(NATIVE).toEqual({ focusable: false, isTVSelectable: false });
  });

  it('is the shared UNFOCUSABLE, not a second copy of it', () => {
    expect(NATIVE).toBe(UNFOCUSABLE);
  });
});

describe('VIRTUAL_FOCUS on the web', () => {
  it('is empty, so the DOM is left exactly as it was', () => {
    expect(WEB).toEqual({});
  });

  it('leaks no isTVSelectable onto a DOM element', () => {
    expect(Object.hasOwn(WEB, 'isTVSelectable')).toBe(false);
    expect(Object.hasOwn(WEB, 'focusable')).toBe(false);
  });
});

describe('both halves', () => {
  it('are spreadable onto a Pressable', () => {
    expect({ accessible: true, ...NATIVE }).toMatchObject({ accessible: true });
    expect({ accessible: true, ...WEB }).toEqual({ accessible: true });
  });
});
