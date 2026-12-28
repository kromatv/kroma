/** One channel of an ink, from 0 to 1: red at 1, green at 3, blue at 5. */
export const channelAt = (ink: string, at: number): number =>
  Number.parseInt(ink.slice(at, at + 2), 16) / 255;
