import type { Mood, MoveName } from '@kromatv/kromies';
import { useEffect, useState } from 'react';

interface Act {
  mood: Mood;
  move: MoveName;
}

const ALONE: Act = { mood: 'joy', move: 'munch' };

const GREETINGS: readonly Act[] = [
  { mood: 'laugh', move: 'wave' },
  { mood: 'delighted', move: 'hop' },
  { mood: 'tickled', move: 'wiggle' },
];

const GREETS_FOR_MS = 3200;

/** What a Kromie does: it eats its popcorn, and greets whoever taps it, each time in another way. */
export function useGreeting() {
  const [taps, setTaps] = useState(0);
  const [greeted, setGreeted] = useState(0);

  useEffect(() => {
    const done = setTimeout(() => setGreeted(taps), GREETS_FOR_MS);
    return () => clearTimeout(done);
  }, [taps]);

  const met = GREETINGS[(taps - 1) % GREETINGS.length] ?? ALONE;
  return { act: taps > greeted ? met : ALONE, greet: () => setTaps((before) => before + 1) };
}
