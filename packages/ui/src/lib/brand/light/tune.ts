import type { Letter } from './palette';

/** When the light of each letter lands on it, on its note of the sound, in seconds after the first. */
export const NOTES: Readonly<Record<Letter, number>> = { k: 0, r: 0.4, m: 0.8, a: 1.2 };

/** Seconds that a light flies for, from the wheel to its letter. */
export const FLIES = 0.6;

/** Seconds that it needs to write the letter then. */
export const WRITES = 0.32;
