import { useEffect, useRef, useState } from 'react';

// One seek per gesture, on release, so a drag never buffers on every move.

export interface SeekDeps {
  duration: () => number;
  seekTo: (absSec: number) => void;
}

export interface SeekGesture {
  seekPreview: number | null;
  scrubPreview: (absSec: number | null) => void;
  scrubCommit: () => void;
}

export function useSeekGesture({ duration, seekTo }: SeekDeps): SeekGesture {
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const previewRef = useRef<number | null>(null);
  // In a ref, so the handlers read it at once.
  const updatePreview = (v: number | null) => {
    previewRef.current = v;
    setSeekPreview(v);
  };

  const clamp = (t: number) => {
    const total = duration();
    return Math.max(0, total > 0 ? Math.min(total - 1, t) : t);
  };

  const scrubCommit = () => {
    const target = previewRef.current;
    updatePreview(null);
    if (target != null) {
      seekTo(target);
    }
  };

  const scrubPreview = (absSec: number | null) => updatePreview(absSec && clamp(absSec));

  // A seek still pending when the player goes.
  useEffect(
    () => () => {
      const target = previewRef.current;
      if (target != null) {
        seekTo(target);
      }
    },
    [seekTo],
  );

  return { seekPreview, scrubPreview, scrubCommit };
}
