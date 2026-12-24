import { describe, expect, it } from 'vitest';
import { isStepComplete, isStepReachable, seatOf, seekStep } from './step-order';

const steps = ['library', 'account', 'network', 'done'];
const any = () => true;
const isLast = (step: string) => step === 'done';
const progress = { steps, index: 1, reached: 2 };

describe('the next step to go to', () => {
  it('goes one step on, or one step back', () => {
    expect(seekStep(steps, { from: 1, delta: 1 }, any)).toBe(2);
    expect(seekStep(steps, { from: 1, delta: -1 }, any)).toBe(0);
  });

  it('goes over the steps that are not admitted', () => {
    expect(seekStep(steps, { from: 0, delta: 1 }, isLast)).toBe(3);
  });

  it('finds none past either end', () => {
    expect(seekStep(steps, { from: 3, delta: 1 }, any)).toBe(-1);
    expect(seekStep(steps, { from: 0, delta: -1 }, any)).toBe(-1);
  });
});

describe('the place of a value', () => {
  it('is its index, or the first place for a value that is not a step', () => {
    expect(seatOf(steps, 'network')).toBe(2);
    expect(seatOf(steps, 'nowhere')).toBe(0);
  });
});

describe('a step that is done', () => {
  it('is one the flow has gone past', () => {
    expect(steps.map((step) => isStepComplete(progress, step))).toEqual([true, true, false, false]);
  });

  it('is only what the owner lists, when the owner keeps the list', () => {
    const owned = { ...progress, complete: ['done'] };

    expect(steps.map((step) => isStepComplete(owned, step))).toEqual([false, false, false, true]);
  });

  it('is never one the flow does not have', () => {
    expect(isStepComplete(progress, 'nowhere')).toBe(false);
  });
});

describe('a step a press may go to', () => {
  it('is any the flow has been to', () => {
    expect(steps.map((step) => isStepReachable(progress, step))).toEqual([true, true, true, false]);
  });

  it('is never a disabled one, nor one the flow does not have', () => {
    const shut = { ...progress, disabled: ['library'] };

    expect(isStepReachable(shut, 'library')).toBe(false);
    expect(isStepReachable(shut, 'nowhere')).toBe(false);
  });

  it('is the current one, a complete one or an open one when the owner keeps the list', () => {
    const owned = { ...progress, complete: ['library'], open: ['done'] };

    expect(steps.map((step) => isStepReachable(owned, step))).toEqual([true, true, false, true]);
  });
});
