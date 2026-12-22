import type { MessageKey } from '@kromatv/i18n';

/** What an invited person fills in to make their account. */
export interface NewAccount {
  email: string;
  username: string;
  password: string;
  photo: File | null;
}

export const EMPTY_ACCOUNT: NewAccount = { email: '', username: '', password: '', photo: null };

const MIN_PASSWORD_LENGTH = 4;

/** Whether the account holds enough to be sent. */
export function isComplete({ email, username, password }: NewAccount): boolean {
  return email.includes('@') && username.trim() !== '' && password.length >= MIN_PASSWORD_LENGTH;
}

const REFUSALS: readonly (readonly [RegExp, MessageKey])[] = [
  [/403|invalid|expir/i, 'auth.inviteInvalid'],
  [/409|déjà|exist/i, 'auth.emailTaken'],
];

/** Why the server did not create the account. */
export function registerFailure(reason: unknown): MessageKey {
  const message = reason instanceof Error ? reason.message : '';
  const refusal = REFUSALS.find(([said]) => said.test(message));
  return refusal?.[1] ?? 'auth.registerFailed';
}
