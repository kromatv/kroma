import { describe, expect, it } from 'vitest';
import { type PinStep, stepSubtitle, turnAfter } from './pin-steps';

describe('after the current PIN', () => {
  it('asks for a new one when the PIN is being changed', () => {
    expect(turnAfter({ kind: 'current', goal: 'change' }, '1111')).toEqual({
      kind: 'ask',
      step: { kind: 'new', current: '1111' },
      mismatch: false,
    });
  });

  it.each(['remove', 'unlock'] as const)('spends it when it was asked for to %s', (goal) => {
    expect(turnAfter({ kind: 'current', goal }, '1111')).toEqual({ kind: goal, pin: '1111' });
  });
});

describe('after a new PIN', () => {
  it('asks for it again, and still knows the current one', () => {
    expect(turnAfter({ kind: 'new', current: '1111' }, '2222')).toEqual({
      kind: 'ask',
      step: { kind: 'confirm', current: '1111', first: '2222' },
      mismatch: false,
    });
  });

  it('saves it once both codes are the same', () => {
    const step: PinStep = { kind: 'confirm', current: '1111', first: '2222' };

    expect(turnAfter(step, '2222')).toEqual({ kind: 'save', pin: '2222', current: '1111' });
  });

  it('starts it again when the codes differ', () => {
    const step: PinStep = { kind: 'confirm', current: '1111', first: '2222' };

    expect(turnAfter(step, '3333')).toEqual({
      kind: 'ask',
      step: { kind: 'new', current: '1111' },
      mismatch: true,
    });
  });
});

describe('the line over the code', () => {
  it.each<[string, PinStep]>([
    ['pin.clearSubtitle', { kind: 'current', goal: 'remove' }],
    ['pin.changeSubtitle', { kind: 'current', goal: 'change' }],
    ['pin.changeSubtitle', { kind: 'current', goal: 'unlock' }],
    ['pin.setSubtitle', { kind: 'new' }],
    ['pin.confirmSubtitle', { kind: 'confirm', first: '1111' }],
  ])('is %s for %o', (subtitle, step) => {
    expect(stepSubtitle(step)).toBe(subtitle);
  });
});
