import { directionOf } from '@kromatv/i18n';
import { type KeyboardEvent, useState } from 'react';
import { DAYS } from '#status/lib/days';
import { useLanguage } from '#status/lib/language.context';

/** Where today stands in the ninety days. */
export const TODAY = DAYS - 1;

const FORWARD = { ltr: 'ArrowRight', rtl: 'ArrowLeft' } as const;
const BACK = { ltr: 'ArrowLeft', rtl: 'ArrowRight' } as const;

/** The day a reader points at or moved to with the arrow keys, null for none. */
export function useChosenDay() {
  const direction = directionOf(useLanguage().lang);
  const [chosen, setChosen] = useState<number | null>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === FORWARD[direction] || event.key === BACK[direction]) {
      event.preventDefault();
      const step = event.key === FORWARD[direction] ? 1 : -1;
      setChosen((at) => Math.min(TODAY, Math.max(0, (at ?? TODAY) + step)));
    }
  };
  const leave = () => setChosen(null);
  const onFocus = () => setChosen((at) => at ?? TODAY);
  return {
    chosen,
    setChosen,
    handlers: { onKeyDown, onFocus, onBlur: leave, onPointerLeave: leave },
  };
}
