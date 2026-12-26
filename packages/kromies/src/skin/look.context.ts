import { createContext } from 'react';
import { FULL } from './groom';

/** How the Kromies of one scene are drawn. */
export interface Look {
  /** How strong the lamps behind them are, from 0. */
  lamps: number;
  /** Planted on each of them. More than its size on the screen has pixels for are not drawn. */
  hairs: number;
}

export const LOOK: Look = { lamps: 1, hairs: FULL };

export const LookContext = createContext(LOOK);
