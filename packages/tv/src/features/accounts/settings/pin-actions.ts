import type { User } from '@kromatv/client/accounts';
import type { PinStep } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { RowIcon } from '#tv/shared/settings/items';

export interface PinAction {
  icon: RowIcon;
  label: MessageKey;
  step: PinStep;
}

const SET: readonly PinAction[] = [
  { icon: 'lock', label: 'profileMenu.setPin', step: { kind: 'new' } },
];

const MANAGE: readonly PinAction[] = [
  { icon: 'pencil', label: 'profileMenu.changePin', step: { kind: 'current', goal: 'change' } },
  { icon: 'lock-open', label: 'profileMenu.removePin', step: { kind: 'current', goal: 'remove' } },
];

export function pinActions(user: Pick<User, 'hasPin'>): readonly PinAction[] {
  return user.hasPin ? MANAGE : SET;
}
