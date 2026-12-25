import type { KromaClient } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';

/** One PIN asked of the person, and what the ones before it were. */
export type PinStep =
  | { kind: 'current'; goal: 'change' | 'remove' | 'unlock' }
  | { kind: 'new'; current?: string }
  | { kind: 'confirm'; current?: string; first: string };

/** What a whole PIN leads to: another step, or something to do with it. */
export type PinTurn =
  | { kind: 'ask'; step: PinStep; mismatch: boolean }
  | { kind: 'remove' | 'unlock'; pin: string }
  | { kind: 'save'; pin: string; current?: string };

/** What a PIN given to the last step is for. */
export type PinCall = Exclude<PinTurn, { kind: 'ask' }>;

const ask = (step: PinStep): PinTurn => ({ kind: 'ask', step, mismatch: false });

/** What `pin` typed at `step` leads to. A new PIN is asked for twice, and once
 * more from the start when the two differ. */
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

/** Saves the PIN of `call`, or takes the one in place off. */
export function sendPin(
  accounts: Pick<KromaClient['accounts'], 'setPin' | 'clearPin'>,
  call: PinCall,
) {
  return call.kind === 'save'
    ? accounts.setPin(call.pin, call.current)
    : accounts.clearPin(call.pin);
}

/** The line over the PIN field at `step`. */
export function stepSubtitle(step: PinStep): MessageKey {
  if (step.kind === 'current') {
    return step.goal === 'remove' ? 'pin.clearSubtitle' : 'pin.changeSubtitle';
  }
  return step.kind === 'confirm' ? 'pin.confirmSubtitle' : 'pin.setSubtitle';
}
