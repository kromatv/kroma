import { useFrame, useThree } from '@react-three/fiber';
import { use, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SceneRoomContext } from '#site/components/scene/scene-room.context';
import { everyFrame } from '#site/lib/every-frame';
import { Pace } from '#site/lib/pace';
import { sharpnessOf } from '#site/lib/scene/sharpness';
import { TIME } from '#site/lib/scene/time';

/** The scene does not jump ahead after a frame that took longer, in seconds. */
const LONGEST = 0.1;

const BEFORE_ALL = -3;

export interface PulseProps {
  isRunning: boolean;
  /** Whether the reader sees it. */
  isOpen: boolean;
  /** Told how many pixels to draw for one of the page. */
  onSharpness: (sharpness: number) => void;
}

function useOwnTime(): void {
  const passed = useRef(0);
  useFrame((_, seconds) => {
    passed.current += seconds;
    TIME.value = passed.current;
  }, BEFORE_ALL);
}

/** A canvas that gets another size is empty until it is drawn, so it is drawn at once. */
function useNewSize({ isOpen }: Pick<PulseProps, 'isOpen'>): void {
  const sharpness = useThree((state) => state.viewport.dpr);
  const size = useThree((state) => state.size);
  const clock = useThree((state) => state.clock);
  const advance = useThree((state) => state.advance);
  useLayoutEffect(() => {
    if (isOpen && size.width > 0 && sharpness > 0) {
      advance(clock.elapsedTime);
    }
  }, [isOpen, sharpness, size, clock, advance]);
}

/** Draws the scene again and again while it runs, as sharply as the device can. */
export function Pulse({ isRunning, isOpen, onSharpness }: Readonly<PulseProps>) {
  const { giveUp } = use(SceneRoomContext);
  const size = useThree((state) => state.size);
  const clock = useThree((state) => state.clock);
  const advance = useThree((state) => state.advance);
  const [pace] = useState(() => new Pace(1));
  const [scale, setScale] = useState(1);
  useOwnTime();
  useNewSize({ isOpen });
  useEffect(() => onSharpness(sharpnessOf(size, scale)), [size, scale, onSharpness]);
  useEffect(() => {
    if (!isRunning) {
      return undefined;
    }
    return everyFrame((elapsed) => {
      pace.tick(elapsed);
      setScale(pace.scale);
      if (pace.isTooSlow) {
        giveUp();
      }
      advance(clock.elapsedTime + Math.min(LONGEST, elapsed / 1000));
    });
  }, [isRunning, pace, clock, advance, giveUp]);
  return null;
}
