import { createContext, use, useEffect } from 'react';

/** Tells the body that its left arm carries something. The answer lets go of it. */
export type Hold = () => () => void;

export const HoldContext = createContext<Hold>(() => () => undefined);

/** Keeps the left arm up for as long as the caller is drawn. */
export function useHold(): void {
  const hold = use(HoldContext);
  useEffect(() => hold(), [hold]);
}
