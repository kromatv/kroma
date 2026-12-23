export type Spot = readonly [number, number, number];

export interface Orbit {
  /** Metres from its middle to its sides. */
  wide: number;
  /** Metres from its middle to the front and the back. */
  deep: number;
  /** How high its middle is. */
  high: number;
  /** Metres that the back is above the middle, and the front under it. */
  tilt: number;
  /** Seconds for a whole turn. */
  seconds: number;
}

/** Where the one at this `share` of the orbit is, `time` seconds later. */
export function onOrbit(
  { wide, deep, high, tilt, seconds }: Orbit,
  share: number,
  time: number,
): Spot {
  const angle = 2 * Math.PI * (share + time / seconds);
  return [wide * Math.sin(angle), high - tilt * Math.cos(angle), deep * Math.cos(angle)];
}
