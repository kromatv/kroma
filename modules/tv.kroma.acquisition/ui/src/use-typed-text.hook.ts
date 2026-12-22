import { useState } from 'react';

/** What a field shows when its value says less than its text: a half-typed
 *  line or decimal stays as typed, while `onType` reads each change. `written`
 *  is the text it opens on. */
export function useTypedText(written: string, onType: (text: string) => void) {
  const [value, setValue] = useState(written);
  const onValueChange = (next: string) => {
    setValue(next);
    onType(next);
  };
  return { value, onValueChange };
}
