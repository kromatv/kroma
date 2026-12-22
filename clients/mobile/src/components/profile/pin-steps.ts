import type { MessageKey } from '@kromatv/i18n';

/** One code asked of the person, and what the ones before it were. */
export type PinStep =
  | { kind: 'current'; goal: 'change' | 'remove' | 'unlock' }
  | { kind: 'new'; current?: string }
  | { kind: 'confirm'; current?: string; first: string };

/** What a whole code leads to: another step, or something to do with it. */
export type PinTurn =
  | { kind: 'ask'; step: PinStep; mismatch: boolean }
  | { kind: 'remove' | 'unlock'; pin: string }
  | { kind: 'save'; pin: string; current?: string };

const ask = (step: PinStep): PinTurn => ({ kind: 'ask', step, mismatch: false });

export function turnAfter(step: PinStep, pin: string): PinTurn {
  if (step.kind === 'current') {
    return step.goal === 'change' ? ask({ kind: 'new', current: pin }) : { kind: step.goal, pin };
  }
  const { current } = step;
  if (step.kind === 'new') {
    return ask({ kind: 'confirm', current, first: pin });
  }
  if (pin !== step.first) {
    return { kind: 'ask', step: { kind: 'new', current }, mismatch: true };
  }
  return { kind: 'save', pin, current };
}

export function stepSubtitle(step: PinStep): MessageKey {
  if (step.kind === 'current') {
    return step.goal === 'remove' ? 'pin.clearSubtitle' : 'pin.changeSubtitle';
  }
  return step.kind === 'confirm' ? 'pin.confirmSubtitle' : 'pin.setSubtitle';
}
