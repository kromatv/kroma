import { useRef, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { SlideTarget } from './nav-pill-context';
import type { LensOwner } from './use-lens-owner.hook';

/** The items a finger can land on, and the one it is over. `show` moves the
 *  preview, `preview` moves it and says so. */
export function usePreview(onPreview: ((label: string | null) => void) | undefined) {
  const targets = useRef(new Map<string, SlideTarget>());
  // The finger's own copy of the preview owner: a slide crosses items faster
  // than the state behind it commits.
  const under = useRef<string | null>(null);
  const [hover, setHover] = useState<LensOwner | null>(null);

  // The rect is read once, as the preview lands: item geometry cannot move
  // under a finger mid-slide.
  const show = useStableCallback((id: string | null) => {
    under.current = id;
    setHover(id === null ? null : { id, rect: targets.current.get(id)?.rect() ?? null });
  });
  const preview = useStableCallback((id: string | null) => {
    show(id);
    onPreview?.(id === null ? null : (targets.current.get(id)?.label ?? null));
  });
  const enrol = (id: string, target: SlideTarget) => {
    targets.current.set(id, target);
  };
  const withdraw = (id: string) => {
    targets.current.delete(id);
  };
  return { targets, under, hover, show, preview, enrol, withdraw };
}

/** @see usePreview */
export type Preview = ReturnType<typeof usePreview>;
