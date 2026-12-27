import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PageTheme } from '#mobile/components/page-theme.component';
import { MOBILE } from '#mobile/lib/theme';

/** The dark page a player stands on, whatever look the app is in. */
export function PlayerGround({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PageTheme theme={MOBILE}>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </PageTheme>
  );
}
