import { useEffect, useRef } from 'react';
import { type Beams, shineBeams } from '#site/lib/beams/beams';

const wantsMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The beams of the KROMA intro on a canvas, coming out of the `lamp`, dimmer
 *  behind the `words`. They stand still for a reader who asked for less motion. */
export function useBeams() {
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
    });
    beams.current = light;
    if (wantsMotion()) {
      light?.play();
    }
    return light?.stop;
  }, []);
  return { canvas, lamp, words, beams };
}
