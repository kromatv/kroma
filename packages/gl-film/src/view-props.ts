import type { GlFilm } from './film';

export interface GlFilmViewProps {
  film: GlFilm;
  /** When the film began, in milliseconds since 1970. It waits on its first frame while there is none. */
  begun: number | null;
  /** Whether it may go on past its rest, to its end. It cannot be taken back. */
  mayEnd: boolean;
  /** The film is there and can begin. */
  onReady?: () => void;
  /** It drew its last frame, which stays. */
  onEnd?: () => void;
  /** This device cannot draw it. */
  onFail?: () => void;
}
