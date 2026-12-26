import { createContext } from 'react';

/** Whether nothing but the ground colour lies behind what is drawn here, so a fade can be a cover of that colour, which looks the same as a mask and costs less. */
export const OnGround = createContext(false);
