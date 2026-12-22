import { describe, expect, it } from 'vitest';
import { pinActions, pinMove, pinSubtitle } from './pin-steps';

describe('pinActions', () => {
  it('offers a profile with no PIN to set one', () => {
    expect(pinActions({ hasPin: false })).toEqual([
      { icon: 'lock', label: 'profileMenu.setPin', step: { kind: 'new' } },
    ]);
  });

  it('asks for the current PIN before changing or removing it', () => {
    expect(pinActions({ hasPin: true })).toEqual([
      {
        icon: 'pencil',
        label: 'profileMenu.changePin',
        step: { kind: 'current', next: 'change' },
      },
      {
        icon: 'lock-open',
        label: 'profileMenu.removePin',
        step: { kind: 'current', next: 'remove' },
      },
    ]);
  });
});

describe('pinMove', () => {
  it('asks for a new PIN once the current one is given', () => {
    expect(pinMove({ kind: 'current', next: 'change' }, '1111')).toEqual({
      kind: 'ask',
      step: { kind: 'new', current: '1111' },
    });
  });

  it('removes the PIN with the current one', () => {
    expect(pinMove({ kind: 'current', next: 'remove' }, '1111')).toEqual({
      kind: 'remove',
      current: '1111',
    });
  });

  it('asks for a new PIN twice', () => {
    expect(pinMove({ kind: 'new', current: '1111' }, '2222')).toEqual({
      kind: 'ask',
      step: { kind: 'confirm', current: '1111', first: '2222' },
    });
  });

  it('saves a new PIN given twice the same', () => {
    expect(pinMove({ kind: 'confirm', current: '1111', first: '2222' }, '2222')).toEqual({
      kind: 'save',
      pin: '2222',
      current: '1111',
    });
  });

  it('asks for the new PIN again when the two differ', () => {
    expect(pinMove({ kind: 'confirm', current: '1111', first: '2222' }, '3333')).toEqual({
      kind: 'ask',
      step: { kind: 'new', current: '1111' },
      refused: 'pin.mismatch',
    });
  });
});

describe('pinSubtitle', () => {
  it.each([
    [{ kind: 'current', next: 'change' }, 'pin.changeSubtitle'],
    [{ kind: 'current', next: 'remove' }, 'pin.clearSubtitle'],
    [{ kind: 'new' }, 'pin.setSubtitle'],
    [{ kind: 'confirm', first: '1111' }, 'pin.confirmSubtitle'],
  ] as const)('says what is asked at %o', (step, words) => {
    expect(pinSubtitle(step)).toBe(words);
  });
});
