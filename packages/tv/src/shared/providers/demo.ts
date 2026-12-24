import { createContext, useContext } from 'react';

/** A public demo: its visitors share one account, and have no server of their own. */
export interface Demo {
  /** Opens the demo again, for a visitor it could not sign in. */
  reopen: () => void;
}

const DemoContext = createContext<Demo | undefined>(undefined);

export const DemoProvider = DemoContext.Provider;

/** The demo this app is, or undefined in an app of its own. */
export function useDemo(): Demo | undefined {
  return useContext(DemoContext);
}
