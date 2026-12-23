import { useEffect, useRef } from 'react';
import { type Beams, shineBeams } from '#site/lib/beams/beams';
import { drawsMotion } from '#site/lib/device';

/** The beams of the KROMA intro on a canvas, coming out of the `lamp`, dimmer
 *  behind the `words`, in every colour of the ring or mostly in one. They stand still for a
 *  reader who asked for less motion, and on a device with no graphics card. */
export function useBeams(color?: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lamp = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const beams = useRef<Beams | null>(null);
  useEffect(() => {
    if (!canvas.current || !lamp.current || !words.current) {
      return undefined;
    }
    const light = shineBeams({
      canvas: canvas.current,
      lamp: lamp.current,
      words: words.current,
      color,
    });
    beams.current = light;
    if (drawsMotion()) {
      light?.play();
    }
    return light?.stop;
  }, [color]);
  return { canvas, lamp, words, beams };
}
