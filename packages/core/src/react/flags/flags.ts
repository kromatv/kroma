import { type FlagKey, type FlagValues, isFlagOn } from '@kromatv/client/flags';
import { createContext, useContext } from 'react';

const FlagsContext = createContext<FlagValues | undefined>(undefined);

/** Hands down which features the signed-in account has: its user's `flags`. */
export const FlagsProvider = FlagsContext.Provider;

/** Everything the server said of the account's features, or undefined with
 *  nobody signed in and on a server that says nothing of them. */
export function useFlagValues(): FlagValues | undefined {
  return useContext(FlagsContext);
}

/** Whether the signed-in account has a feature. A change an owner makes reaches
 *  it at once. Outside a `FlagsProvider` a released feature is on and one still
 *  being tried is off. */
export function useFlag(flag: FlagKey): boolean {
  return isFlagOn(flag, useFlagValues());
}
