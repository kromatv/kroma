import { createContext, type ReactNode, useContext } from 'react';

/** How far, in px, the device's own furniture (status bar, notch, home
 *  indicator) reaches into each edge of the window. */
export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const NONE: SafeInsets = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

const SafeInsetsContext = createContext<SafeInsets>(NONE);

/** Tells the kit's full-window surfaces (a dialog, a sheet) where the window is
 *  safe to draw in. React Native measures no insets of its own, so a phone
 *  shell passes the ones its safe-area library reports. */
export function SafeInsetsProvider({
  insets,
  children,
}: Readonly<{ insets: SafeInsets; children?: ReactNode }>) {
  return <SafeInsetsContext value={insets}>{children}</SafeInsetsContext>;
}

/** The insets a shell reported, zero on every edge where none did. */
export function useSafeInsets(): SafeInsets {
  return useContext(SafeInsetsContext);
}
