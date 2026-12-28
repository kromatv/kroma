import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, preferredAudioIndex } from '@kromatv/core';
import { type RefObject, useEffect, useRef, useState } from 'react';

export interface AudioPick {
  index: number;
  /** The index for a reader outside a render. */
  indexRef: RefObject<number>;
  /** Moves on every pick, one of the track already playing included. */
  nonce: number;
  pick: (index: number) => void;
}

/** The track a title opens on for a viewer who hears `audioLanguage`. */
export function openingAudioIndex(item: MediaItem, audioLanguage?: string | null): number {
  const tracks = audioTracksOf(item);
  const preferred = preferredAudioIndex(tracks, audioLanguage);
  if (preferred != null) {
    return preferred;
  }
  return (tracks.find((track) => track.default) ?? tracks[0])?.index ?? 0;
}

/** The soundtrack of a title: the one it opens on, then the viewer's picks, which
 * hold until another title plays. */
export function useAudioPick(item: MediaItem, audioLanguage?: string | null): AudioPick {
  // In the initialiser: the engine muxes the track into its source, so a late switch would load it
  // again.
  const [index, setIndex] = useState(() => openingAudioIndex(item, audioLanguage));
  const [nonce, setNonce] = useState(0);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  });

  // Keyed by id, so a switch by hand is never undone.
  const pickedForRef = useRef(item.id);
  useEffect(() => {
    if (pickedForRef.current === item.id) {
      return;
    }
    pickedForRef.current = item.id;
    setIndex(openingAudioIndex(item, audioLanguage));
  }, [item, audioLanguage]);

  const pick = (picked: number) => {
    setIndex(picked);
    setNonce((n) => n + 1);
  };

  return { index, indexRef, nonce, pick };
}
