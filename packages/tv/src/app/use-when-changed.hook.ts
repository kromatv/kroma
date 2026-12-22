import { useState } from 'react';

/** Calls `adjust` in the render `value` changes in, before anything is drawn,
 * so the state it sets never shows a frame of the old one. */
export function useWhenChanged<Value>(value: Value, adjust: (value: Value) => void) {
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    adjust(value);
  }
}
