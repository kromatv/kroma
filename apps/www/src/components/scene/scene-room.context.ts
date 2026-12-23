import { createContext } from 'react';

/** What a live scene tells the room it is in. */
export interface SceneRoom {
  /** It is drawn, so the picture that stood in for it goes. */
  open: () => void;
  /** It is gone, so the picture comes back. */
  close: () => void;
  /** The browser took its canvas away. It may try once more. */
  lose: () => void;
  /** The device is too slow for it. */
  giveUp: () => void;
}

const nothing = () => undefined;

export const SceneRoomContext = createContext<SceneRoom>({
  open: nothing,
  close: nothing,
  lose: nothing,
  giveUp: nothing,
});
