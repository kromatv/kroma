import type { User } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';
import type { RowIcon } from '#tv/shared/settings/items';

/** Where the PIN pane asks for a PIN: the one in place, a new one, or the new
 * one again. */
export type PinPrompt =
  | { kind: 'current'; next: 'change' | 'remove' }
  | { kind: 'new'; current?: string }
  | { kind: 'confirm'; current?: string; first: string };

export type PinStep = { kind: 'menu'; done: boolean } | PinPrompt;

/** The call a PIN given to the last prompt makes. */
export type PinCall =
  | { kind: 'save'; pin: string; current?: string }
  | { kind: 'remove'; current: string };

/** What a whole PIN given to a prompt leads to: another prompt, or a call. */
export type PinMove = { kind: 'ask'; step: PinPrompt; refused?: MessageKey } | PinCall;

export function pinMove(step: PinPrompt, pin: string): PinMove {
  if (step.kind === 'current') {
    return step.next === 'remove'
      ? { kind: 'remove', current: pin }
      : { kind: 'ask', step: { kind: 'new', current: pin } };
  }
  const { current } = step;
  if (step.kind === 'new') {
    return { kind: 'ask', step: { kind: 'confirm', current, first: pin } };
  }
  return pin === step.first
    ? { kind: 'save', pin, current }
    : { kind: 'ask', step: { kind: 'new', current }, refused: 'pin.mismatch' };
}

export function pinSubtitle(step: PinPrompt): MessageKey {
  if (step.kind === 'current') {
    return step.next === 'remove' ? 'pin.clearSubtitle' : 'pin.changeSubtitle';
  }
  return step.kind === 'confirm' ? 'pin.confirmSubtitle' : 'pin.setSubtitle';
}

export interface PinAction {
  icon: RowIcon;
  label: MessageKey;
  step: PinPrompt;
}

const SET: readonly PinAction[] = [
  { icon: 'lock', label: 'profileMenu.setPin', step: { kind: 'new' } },
];

const MANAGE: readonly PinAction[] = [
  { icon: 'pencil', label: 'profileMenu.changePin', step: { kind: 'current', next: 'change' } },
  { icon: 'lock-open', label: 'profileMenu.removePin', step: { kind: 'current', next: 'remove' } },
];

export function pinActions(user: Pick<User, 'hasPin'>): readonly PinAction[] {
  return user.hasPin ? MANAGE : SET;
}
