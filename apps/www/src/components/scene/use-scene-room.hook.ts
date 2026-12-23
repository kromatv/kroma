import { useMemo, useState } from 'react';
import type { SceneRoom } from '#site/components/scene/scene-room.context';
import { THIS_DEVICE } from '#site/lib/device';

const TRIES = 3;

/** The room of one live scene: whether it is open, and how often it has been lost. */
export function useSceneRoom() {
  const [isOpen, setIsOpen] = useState(false);
  const [lost, setLost] = useState(0);
  const room = useMemo<SceneRoom>(
    () => ({
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      lose: () => setLost((times) => times + 1),
      giveUp: () => {
        THIS_DEVICE.tooSlowFor += 1;
        setLost(TRIES);
      },
    }),
    [],
  );
  return { room, isOpen, lost, canTry: lost < TRIES };
}
