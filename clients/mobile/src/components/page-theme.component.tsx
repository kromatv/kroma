import { onPaper, type Theme, ThemeProvider } from '@kromatv/ui/kit';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';

/** Stands what it holds, and the phone's status bar over it, on `theme`. */
export function PageTheme({ theme, children }: Readonly<{ theme: Theme; children: ReactNode }>) {
  return (
    <ThemeProvider theme={theme}>
      <StatusBar style={onPaper(theme) ? 'dark' : 'light'} />
      {children}
    </ThemeProvider>
  );
}
