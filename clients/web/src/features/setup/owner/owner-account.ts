import { isEmail, isPassword, isUsername } from '@kromatv/client/accounts';

/** The part of the owner's account they may change later in the setup. */
export interface OwnerProfile {
  username: string;
  email: string;
}

/** What the server needs to make the account that owns it. */
export interface OwnerAccount extends OwnerProfile {
  password: string;
}

export const EMPTY_ACCOUNT: OwnerAccount = { username: '', email: '', password: '' };

export function isProfileValid({ username, email }: OwnerProfile): boolean {
  return isUsername(username) && isEmail(email);
}

export function isAccountValid(account: OwnerAccount): boolean {
  return isProfileValid(account) && isPassword(account.password);
}

export function isSameProfile(one: OwnerProfile, other: OwnerProfile): boolean {
  return one.username === other.username && one.email === other.email;
}
