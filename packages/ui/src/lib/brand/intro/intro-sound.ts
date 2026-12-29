export interface IntroSound {
  play: () => void;
  /** Fades it out, and stops it. */
  fade: () => void;
  /** Whether the browser keeps it silent until somebody touches the page. */
  isRefused: boolean;
}

export interface IntroSoundOptions {
  isSilent: boolean;
}

/** Told the second the sound is at when it is heard, and how to move it to another one. */
export type Heard = (seconds: number, seek: (seconds: number) => void) => void;

export const FADE_MS = 300;
