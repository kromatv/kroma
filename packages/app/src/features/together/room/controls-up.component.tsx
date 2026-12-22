import { createContext, useContext, useEffect } from 'react';

/** Keeps a player's controls up, until the release it answers runs. */
export type HoldControls = () => () => void;

/** How the parts of a player keep up the controls they sit in, where those go
 *  by themselves. */
export const HoldControlsContext = createContext<HoldControls | null>(null);

/** Keeps the controls of the player around it up for as long as it is drawn, so
 *  what opened from one of them does not go with them. Draws nothing. */
export function ControlsUp() {
  const hold = useContext(HoldControlsContext);
  useEffect(() => hold?.(), [hold]);
  return null;
}
