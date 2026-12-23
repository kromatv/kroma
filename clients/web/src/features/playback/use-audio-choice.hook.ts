import type { AudioTrack } from '@kromatv/client/media';
import { audioTracksOf, preferredAudioIndex } from '@kromatv/core';
import { useState } from 'react';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

export interface AudioChoice {
  audioTracks: AudioTrack[];
  audioIndex: number;
  setAudioIndex: (index: number) => void;
}

function defaultIndex(tracks: readonly AudioTrack[]): number {
  const track = tracks.find((candidate) => candidate.default) ?? tracks[0];
  return track?.index ?? 0;
}

/** The sound a title plays with: the file's default track, then the account's
 * preferred language, applied once when the account is known. */
export function useAudioChoice(item: MovieView): AudioChoice {
  const { user } = useAuth();
  const audioTracks = audioTracksOf(item);
  const [audioIndex, setAudioIndex] = useState(() => defaultIndex(audioTracks));

  const [prefApplied, setPrefApplied] = useState(false);
  if (!prefApplied && user) {
    setPrefApplied(true);
    const preferred = preferredAudioIndex(audioTracks, user.audioLanguage);
    if (preferred !== null) {
      setAudioIndex(preferred);
    }
  }

  return { audioTracks, audioIndex, setAudioIndex };
}
