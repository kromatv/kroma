import { useState } from 'react';

/** The handlers a control hands its focus moves to. */
export interface FocusWatch {
  onFocus: () => void;
  onBlur: () => void;
}

/** Which of a few controls has the focus, if any, and what each hands its focus
 * moves to. A blur may land after the next control took the focus, so it only
 * counts from the control that still holds it. `onFocus` runs on every arrival. */
export function useFocusHolder<Id extends string>(
  onFocus?: () => void,
): { holder: Id | null; watch: (id: Id) => FocusWatch } {
  const [holder, setHolder] = useState<Id | null>(null);
  const watch = (id: Id) => ({
    onFocus: () => {
      setHolder(id);
      onFocus?.();
    },
    onBlur: () => setHolder((current) => (current === id ? null : current)),
  });
  return { holder, watch };
}
