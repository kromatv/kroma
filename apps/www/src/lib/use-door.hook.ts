import { useEffect, useState } from 'react';
import { useSeen } from '#site/lib/use-seen.hook';
import { wantsMotion } from '#site/lib/wants-motion';

const SHUT_FOR_MS = 2200;

export type Door = 'shut' | 'open';

/** A door that stays shut for a moment once the reader has it in sight, then opens by itself. What
 *  the reader chooses wins over that. */
export function useDoor<T extends HTMLElement>() {
  const { target, isSeen } = useSeen<T>();
  const [door, setDoor] = useState<Door>('shut');
  const [isChosen, setIsChosen] = useState(false);

  useEffect(() => {
    if (!isSeen || isChosen) {
      return undefined;
    }
    const opening = setTimeout(() => setDoor('open'), wantsMotion() ? SHUT_FOR_MS : 0);
    return () => clearTimeout(opening);
  }, [isSeen, isChosen]);

  const choose = (chosen: Door) => {
    setIsChosen(true);
    setDoor(chosen);
  };
  return { target, door, choose };
}
