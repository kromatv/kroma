import type { ImageSourcePropType } from 'react-native';

export type Mood = 'hello' | 'busy' | 'ready';

/** What the scene is drawn with, each picture as large as the window. */
export interface InstallerPictures {
  /** The room a Kromie stands in, with its reflection and not itself. */
  rooms: Readonly<Record<Mood, ImageSourcePropType>>;
  kromies: Readonly<Record<Mood, ImageSourcePropType>>;
  /** What flies out of the light during the installation. */
  streaks: ImageSourcePropType;
}

/** The window the pictures are made for, in points, and where in it their light comes from. */
export const WINDOW = { width: 880, height: 560 } as const;
export const LIGHT = { x: 647, y: 367 } as const;
/** Where the Kromie's feet touch the floor. */
export const FEET = { x: 688, y: 437 } as const;

export type InstallOutcome = 'installed' | 'addedToSteam' | 'missingInSteam' | 'refused' | 'failed';

export type InstallerEnd = 'open' | 'openOnce' | 'close';

/** What the shell does for the installer. */
export interface InstallerHost {
  /** Whether the app also opens without being installed. */
  canOpenOnce: boolean;
  install: () => Promise<InstallOutcome>;
  finish: (end: InstallerEnd) => void;
}

/** Where a system shows the apps it has. */
export type AppsPlace = 'startMenu' | 'applicationsMenu' | 'applicationsFolder';
