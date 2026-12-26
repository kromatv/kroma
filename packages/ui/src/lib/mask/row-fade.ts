/** The ends of a row that dissolve because there is more behind them. */
export interface RowFade {
  start: boolean;
  end: boolean;
  /** How far the box that clips the row reaches past it on each side, in px: nothing shows there. */
  reach: number;
  /** How far into the row the fade runs, in px. */
  ramp: number;
}
