import type { RefObject } from 'react';

export interface BeamCanvasProps {
  canvas: RefObject<HTMLCanvasElement | null>;
  className?: string;
}

/** What the beams are drawn on, behind the rest of their section. */
export function BeamCanvas({ canvas, className = '' }: Readonly<BeamCanvasProps>) {
  return <canvas ref={canvas} aria-hidden className={`stage-beams ${className}`.trimEnd()} />;
}
