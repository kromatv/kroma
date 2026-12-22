import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useContext, useEffect } from 'react';
import {
  type TvServer,
  type TvSession,
  useTvSession,
} from '#tv/shared/providers/use-tv-session.hook';

const AuthCtx = createContext<TvSession | null>(null);

interface AuthProviderProps extends TvServer {
  onSignedInChange: (signedIn: boolean) => void;
  children: ReactNode;
}

export function AuthProvider({
  onSignedInChange,
  children,
  ...server
}: Readonly<AuthProviderProps>) {
  const auth = useTvSession(server);
  const signedIn = auth.ready && auth.session !== null;

  useEffect(() => {
    onSignedInChange(signedIn);
  }, [signedIn, onSignedInChange]);

  return <AuthCtx.Provider value={auth}>{children}</AuthCtx.Provider>;
}

export function useAuth(): TvSession {
  return useRequiredContext(AuthCtx, 'useAuth() must be used inside <AuthProvider>');
}

export function useAuthMaybe(): TvSession | null {
  return useContext(AuthCtx);
}
