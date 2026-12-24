import type {
  AccountAvatar,
  AuthResult,
  InviteToken,
  StoredSession,
  User,
  UserId,
} from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import type { ActivateResult } from '@kromatv/ui';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext } from 'react';

export interface AuthValue {
  user: User | null;
  ready: boolean;
  client: QueryClient;
  accounts: StoredSession[];
  login: (email: string, password: string) => Promise<void>;
  loginPasskey: () => Promise<void>;
  /** Opens the session a sign-in made elsewhere returned. */
  enter: (result: AuthResult) => void;
  register: (
    email: string,
    username: string,
    password: string,
    picture?: File | AccountAvatar | null,
    inviteToken?: InviteToken,
  ) => Promise<void>;
  activate: (s: StoredSession, pin?: string) => Promise<ActivateResult>;
  switchProfile: () => void;
  forget: (userId: UserId) => void;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
}

export const AuthContext = createContext<AuthValue | null>(null);

/** Access the auth context. Throws if used outside `<AuthProvider>`. */
export function useAuth(): AuthValue {
  return useRequiredContext(AuthContext, 'useAuth must be used within <AuthProvider>');
}

/** The id of the person signed in, or null while nobody is. */
export function useViewerId(): UserId | null {
  const { user } = useAuth();
  return user ? user.id : null;
}
