import { useDrawnInSteps } from '@kromatv/app';
import { useRouterState } from '@tanstack/react-router';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

const ON_SCREEN = 2;

interface Place {
  height: number;
  seen: number;
}

interface Visit {
  location: { state: { __TSR_key?: string } };
}

const placesLeft = new Map<string, Place>();

const keyOf = ({ location }: Visit): string => {
  const { __TSR_key: key = '' } = location.state;
  return key;
};

function placeIn(frame: HTMLElement): Place {
  const above = [...frame.children].filter(
    (section) => section.getBoundingClientRect().top < innerHeight,
  );
  return { height: frame.offsetHeight, seen: above.length };
}

export interface SectionsInSteps {
  frame: RefObject<HTMLDivElement | null>;
  /** How many sections to draw now. */
  drawn: number;
  /** The least the frame measures until every section is drawn. */
  minHeight: number | undefined;
}

/** Draws the `count` sections of the home from the top, those on screen first. Gone
 * back to, the home is as tall as it was left, and what was seen of it is drawn at once. */
export function useSectionsInSteps(count: number): SectionsInSteps {
  const visit = useRouterState({ select: keyOf });
  const [left] = useState(() => placesLeft.get(visit));
  const frame = useRef<HTMLDivElement>(null);
  const drawn = useDrawnInSteps(count, Math.max(ON_SCREEN, left?.seen ?? 0));

  useLayoutEffect(() => {
    const element = frame.current;
    return () => {
      if (element) {
        placesLeft.set(visit, placeIn(element));
      }
    };
  }, [visit]);

  return { frame, drawn, minHeight: drawn < count ? left?.height : undefined };
}
