/** How many rows `count` tiles take with `across` of them in view: as many as they fill, up to
 *  `most`, so a short section leaves no empty half. */
export const rowsFilled = (count: number, across: number, most: number): number =>
  Math.min(most, Math.max(1, Math.floor(count / across)));
