import { Canvas } from '@react-three/fiber';
import { type CSSProperties, useRef } from 'react';
import { CANVAS, FADE, SHARPEST } from './canvas';
import type { StageProps } from './stage.component';
import { useFrameloop } from './use-frameloop.hook';

export interface TheatreProps extends StageProps {
  /** From 0, before the first frame is drawn, to 1. */
  shown: number;
}

const BOX = { position: 'relative' } as const;

function faded(opacity: number): CSSProperties {
  return { position: 'absolute', inset: 0, opacity, transition: `opacity ${FADE}ms` };
}

/** The box a stage is in, with the picture that waits for it. */
export function Theatre({
  label,
  fallback,
  paused,
  className,
  shown,
  children,
}: Readonly<TheatreProps>) {
  const box = useRef<HTMLDivElement>(null);
  const frameloop = useFrameloop(box, { paused });

  return (
    <div
      ref={box}
      className={className}
      style={BOX}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div style={faded(1 - shown)}>{fallback}</div>
      <Canvas {...CANVAS} dpr={[1, SHARPEST]} frameloop={frameloop} style={faded(shown)}>
        {children}
      </Canvas>
    </div>
  );
}
