import type { ReactNode } from 'react';

export interface ClipFilmProps {
  src: string;
  /** Whether `src` is an HLS playlist, and not a file. */
  streamed?: boolean;
  /** False holds it on the picture it is at. */
  playing: boolean;
  /** Fades in when it turns true and out when it turns false. */
  shown: boolean;
  fadeMs: number;
  sound: boolean;
  /** Told when the browser refuses the sound: the clip goes on without. */
  onSilenced: () => void;
  /** Told once its first picture can be seen. */
  onPicture: () => void;
  /** Told at its end, and when it cannot be read. */
  onOver: () => void;
  /** Laid on the film, and fades with it. */
  children?: ReactNode;
}
