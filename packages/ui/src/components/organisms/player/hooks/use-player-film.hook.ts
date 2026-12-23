import { useHeldSeek } from '@kromatv/core/react';
import { type ReactNode, useMemo } from 'react';
import { type PlayerSlots, sortSlots } from '../player-slots';
import type {
  PlayerCloseDetails,
  PlayerCloseReason,
  PlayerController,
  PlayerFlags,
} from '../types';

export interface PlayerFilmOptions {
  controller: PlayerController;
  flags: PlayerFlags;
  onCast?: () => void;
  onClose: (details: PlayerCloseDetails) => void;
  children?: ReactNode;
}

/** What is playing and what the host wrote around it. */
export interface PlayerFilm {
  /** The host's controller, drawn at the seek it is still reaching. */
  c: PlayerController;
  flags: PlayerFlags;
  slots: PlayerSlots;
  onCast?: () => void;
  close: (reason: PlayerCloseReason) => void;
}

export function usePlayerFilm(opts: PlayerFilmOptions): PlayerFilm {
  const { controller, flags, onCast, onClose, children } = opts;
  const c = useHeldSeek(controller);
  const slots = useMemo(() => sortSlots(children), [children]);
  return { c, flags, slots, onCast, close: (reason) => onClose({ reason }) };
}
