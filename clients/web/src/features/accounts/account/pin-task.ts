import type { MessageKey } from '@kromatv/i18n';

/** What the PIN dialog is for: a first PIN, a new one, or none at all. */
export type PinTask = 'set' | 'change' | 'remove';

export type PinStep = 'current' | 'new' | 'confirm';

export const PIN_STEPS: Record<PinTask, readonly PinStep[]> = {
  set: ['new', 'confirm'],
  change: ['current', 'new', 'confirm'],
  remove: ['current'],
};

export const PIN_TITLE: Record<PinTask, MessageKey> = {
  set: 'account.pinDialogSet',
  change: 'account.pinDialogChange',
  remove: 'account.pinDialogRemove',
};

export const PIN_ASK: Record<PinStep, { title: MessageKey; hint: MessageKey }> = {
  current: { title: 'account.pinStepCurrent', hint: 'account.pinStepCurrentHint' },
  new: { title: 'account.pinStepNew', hint: 'account.pinStepNewHint' },
  confirm: { title: 'account.pinStepConfirm', hint: 'account.pinStepConfirmHint' },
};
