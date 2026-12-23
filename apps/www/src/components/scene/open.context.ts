import { createContext } from 'react';

/** Told once the live scene is drawn, so that the picture that stood in for it goes. */
export const OpenContext = createContext<() => void>(() => undefined);
