import { useEffect, useRef, useState } from 'react';

// One seek per gesture, on release, so a drag never buffers on every move.

export interface SeekDeps {
  duration: () => number;
  seekTo: (absSec: number) => void;
}

export interface SeekGesture {
  preview: number | null;
  scrub: (absSec: number | null) => void;
  commit: () => void;
}

export function useSeekGesture({ duration, seekTo }: SeekDeps): SeekGesture {
  const [preview, setPreview] = useState<number | null>(null);
  const previewRef = useRef<number | null>(null);
  // In a ref, so the handlers read it at once.
  const updatePreview = (v: number | null) => {
    previewRef.current = v;
    setPreview(v);
  };

  const clamp = (t: number) => {
    const total = duration();
    return Math.max(0, total > 0 ? Math.min(total - 1, t) : t);
  };

  const commit = () => {
    const target = previewRef.current;
    updatePreview(null);
    if (target != null) {
      seekTo(target);
    }
  };

  const scrub = (absSec: number | null) => updatePreview(absSec === null ? null : clamp(absSec));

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

  return { preview, scrub, commit };
}
