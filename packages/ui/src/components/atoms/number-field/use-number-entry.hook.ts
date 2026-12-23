import { useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { clampTo, type NumberBounds, readNumber, snapTo } from './number-entry';

interface NumberEntryOptions extends NumberBounds {
  value: number;
  onValueChange: (next: number) => void;
  step?: number;
}

function useFollowedText(value: number) {
  const [text, setText] = useState(() => String(value));
  // Adjusted during render, not in an effect, so an outside change (a reset
  // button, a poll) lands without a frame of the stale number.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (Number(text.trim()) !== value) {
      setText(String(value));
    }
  }
  return { text, setText, setSeen };
}

/** The text of a numeric entry over the number it holds. The bounds apply when
 *  it settles and not per keystroke: clamping '1' to a min of 64 while someone
 *  is still typing '150' would store a number the field never showed. */
export function useNumberEntry({ value, onValueChange, step = 1, ...bounds }: NumberEntryOptions) {
  const { text, setText, setSeen } = useFollowedText(value);

  const commit = (next: number) => {
    setSeen(next);
    if (next !== value) {
      onValueChange(next);
    }
  };

  const show = (next: number) => {
    const bounded = clampTo(next, bounds);
    setText(String(bounded));
    commit(bounded);
  };

  const edit = (raw: string) => {
    setText(raw);
    const typed = readNumber(raw);
    if (typed !== undefined) {
      commit(typed);
    }
  };

  const settle = () => show(readNumber(text) ?? value);

  // Stable: it is both steppers' `onPress`, and a fresh one per value
  // re-rendered the two buttons that had not changed.
  const nudge = useStableCallback((direction: -1 | 1) =>
    show(snapTo(value + direction * step, step)),
  );

  return { text, edit, settle, nudge };
}
