import { isPassword, isUsername } from '@kromatv/client/accounts';

/** What an invited person fills in to make their account. */
export interface NewAccount {
  email: string;
  username: string;
  password: string;
  photo: File | null;
}

export const EMPTY_ACCOUNT: NewAccount = { email: '', username: '', password: '', photo: null };

/** Whether the account holds enough to be sent. */
export function isComplete({ email, username, password }: NewAccount): boolean {
  return email.includes('@') && isUsername(username) && isPassword(password);
}
