import { createContext } from 'react';

/** How the Kromies of one scene are drawn. */
export interface Look {
  /** How strong the lamps behind them are, from 0. */
  lamps: number;
}

export const LOOK: Look = { lamps: 1 };

export const LookContext = createContext(LOOK);
