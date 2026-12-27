import { isPassword, isUsername } from '@kromatv/client/accounts';

/** What an account made with a password is made of. */
export interface Credentials {
  email: string;
  username: string;
  password: string;
}

export const NO_CREDENTIALS: Credentials = { email: '', username: '', password: '' };

/** Whether they hold enough to be sent. */
export function areComplete({ email, username, password }: Credentials): boolean {
  return email.includes('@') && isUsername(username) && isPassword(password);
}
