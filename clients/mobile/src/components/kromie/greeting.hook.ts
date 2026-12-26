import type { Mood, MoveName } from '@kromatv/kromies';
import { useEffect, useState } from 'react';

export interface Act {
  mood: Mood;
  move: MoveName;
}

const GREETINGS: readonly Act[] = [
  { mood: 'laugh', move: 'wave' },
  { mood: 'delighted', move: 'hop' },
  { mood: 'tickled', move: 'wiggle' },
];

const GREETS_FOR_MS = 3200;

/** What a Kromie does: what it does alone, until somebody taps it. It greets them, each time in
 *  another way. */
export function useGreeting(alone: Act) {
  const [taps, setTaps] = useState(0);
  const [greeted, setGreeted] = useState(0);

  useEffect(() => {
    const done = setTimeout(() => setGreeted(taps), GREETS_FOR_MS);
    return () => clearTimeout(done);
  }, [taps]);

  const met = GREETINGS[(taps - 1) % GREETINGS.length] ?? alone;
  return { act: taps > greeted ? met : alone, greet: () => setTaps((before) => before + 1) };
}
