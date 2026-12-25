import { describe, expect, it } from 'vitest';
import { pinActions } from './pin-actions';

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
        step: { kind: 'current', goal: 'change' },
      },
      {
        icon: 'lock-open',
        label: 'profileMenu.removePin',
        step: { kind: 'current', goal: 'remove' },
      },
    ]);
  });
});
