import { createContext, useContext } from 'react';

/** A public demo: its visitors share one account, and have no server of their own. */
export interface Demo {
  /** Opens the demo again, for a visitor it could not sign in. */
  reopen: () => void;
}

const DemoContext = createContext<Demo | null>(null);

export const DemoProvider = DemoContext.Provider;

/** The demo this app is, or null in an app of its own. */
export function useDemo(): Demo | null {
  return useContext(DemoContext);
}
