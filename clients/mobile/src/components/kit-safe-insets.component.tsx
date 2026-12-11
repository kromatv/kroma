import { SafeInsetsProvider } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Hands the kit's dialogs and sheets the insets of the phone's status bar,
 *  notch and home indicator, so none of them draws under the system's own. */
export function KitSafeInsets({ children }: Readonly<{ children: ReactNode }>) {
  return <SafeInsetsProvider insets={useSafeAreaInsets()}>{children}</SafeInsetsProvider>;
}
