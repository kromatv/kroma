import { type Credentials, NO_CREDENTIALS } from '@kromatv/app';
import type { AccountAvatar } from '@kromatv/client/accounts';

/** What an invited person fills in to make their account. */
export interface NewAccount extends Credentials {
  /** A photo of their own or an avatar of the server, once they picked one. */
  picture: File | AccountAvatar | null;
}

export const EMPTY_ACCOUNT: NewAccount = { ...NO_CREDENTIALS, picture: null };
