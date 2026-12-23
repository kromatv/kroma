import { createContext } from 'react';
import { FULL } from './groom';

/** How the Kromies of one scene are drawn. */
export interface Look {
  /** Hairs on each. */
  hairs: number;
  /** How strong the lamps behind them are, from 0. */
  lamps: number;
}

export const LOOK: Look = { hairs: FULL, lamps: 1 };

export const LookContext = createContext(LOOK);
