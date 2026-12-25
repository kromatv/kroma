import { beforeEach, describe, expect, it } from 'vitest';
import { createFocusEntry } from './focus-entry';

let entry: ReturnType<typeof createFocusEntry>;
const wouldTakeFocus = (autoFocus: boolean) => autoFocus && !entry.focusSettled();

beforeEach(() => {
  entry = createFocusEntry();
});

describe('focus entry', () => {
  it('keeps simultaneous screens and remounts independent', () => {
    const second = createFocusEntry();
    entry.markFocusSettled();
    expect(entry.focusSettled()).toBe(true);
    expect(second.focusSettled()).toBe(false);
    expect(createFocusEntry().focusSettled()).toBe(false);
  });

  it('lets the first auto-focused control of a screen open it', () => {
    expect(wouldTakeFocus(true)).toBe(true);
  });

  it('refuses a control that mounts after focus has an owner', () => {
    expect(wouldTakeFocus(true)).toBe(true);
    entry.markFocusSettled();
    expect(wouldTakeFocus(true)).toBe(false);
  });

  it('lets the next screen decide again', () => {
    entry.markFocusSettled();
    expect(wouldTakeFocus(true)).toBe(false);
    entry.resetFocusEntry();
    expect(wouldTakeFocus(true)).toBe(true);
  });

  it('never claims focus without autoFocus', () => {
    expect(wouldTakeFocus(false)).toBe(false);
  });
});
