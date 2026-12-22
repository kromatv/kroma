import {
  type AuthConfig,
  DEFAULT_SIGN_IN_METHODS,
  type SignInMethods,
} from '@kromatv/client/accounts';

/** The ways into a server, or what a server too old to list them offers. */
export function offeredMethods(config: AuthConfig | null | undefined): SignInMethods {
  return config?.signIn ?? DEFAULT_SIGN_IN_METHODS;
}
