import type { AuthResult, User } from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import type { MobileAccount, ProfilePointer, ServerEntry } from '#mobile/lib/storage';

export interface AuthSession {
  status: 'booting' | 'signedOut' | 'signedIn';
  serverUrl: string | null;
  client: QueryClient | null;
  user: User | null;
  servers: ServerEntry[];
  accounts: MobileAccount[];
  /** The profiles taken off the picker, which their server may still offer. */
  removed: readonly ProfilePointer[];
  connect: (url: string) => Promise<void>;
  selectServer: (url: string) => void;
  renameServer: (url: string, name: string) => void;
  /** Puts the profiles of a server that were taken off the picker back on it. */
  restoreProfiles: (url: string) => void;
  /** Opens the session a sign-in made another way returned. */
  adopt: (serverUrl: string, result: AuthResult) => void;
  // PIN-locked profiles need `pin` (401 body `pinRequired: true` otherwise).
  switchAccount: (account: MobileAccount, pin?: string) => Promise<void>;
  /** Opens a remembered profile with its server out of reach, on what the
   *  phone kept of it. `pin`, checked on the phone, is spent once the server
   *  answers again. */
  enterOffline: (account: MobileAccount, pin?: string) => Promise<void>;
  /** Clear the PIN-verified flag the server keeps on a stored credential, so
   *  the next exchange re-prompts. */
  relockAccount: (account: MobileAccount) => Promise<void>;
  switchProfile: () => void;
  signOut: () => void;
  forgetAccount: (account: MobileAccount) => void;
  /** Takes a profile off the picker, signed out of this phone if it was in. */
  removeProfile: (profile: ProfilePointer) => void;
  /** Takes a server off the phone, and signs out every profile kept for it. */
  forgetServer: (url: string) => void;
  setUser: (user: User) => void;
  setRequestLocale: (locale: string) => void;
  requestLocale: () => string;
}
