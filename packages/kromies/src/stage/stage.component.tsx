import { Canvas } from '@react-three/fiber';
import { type ReactNode, useRef } from 'react';
import { Boundary } from './boundary';
import { Framed } from './framed.component';
import { FIELD_OF_VIEW } from './framing';
import { Lights } from './lights.component';
import { Row } from './row.component';
import { useFrameloop } from './use-frameloop.hook';

export interface StageProps {
  /** What a screen reader is told the picture is. Left out, the picture is decoration. */
  label?: string;
  /** Drawn where there is no WebGL 2: a picture of the same thing. */
  fallback?: ReactNode;
  className?: string;
  /** The <Kromie.Root>s, side by side in the order they are written. */
  children: ReactNode;
}

const CAMERA = { fov: FIELD_OF_VIEW, near: 0.1, far: 60 };

const GL = { alpha: true, antialias: true };

const SCENE = { environmentIntensity: 0.38 };

/** The one canvas that several Kromies share. It stops drawing while it is off the screen, and
 *  holds still for a reader who asked for less motion. */
export function Stage({ label, fallback = null, className, children }: Readonly<StageProps>) {
  const box = useRef<HTMLDivElement>(null);
  const frameloop = useFrameloop(box);

  return (
    <Boundary fallback={fallback}>
      <div
        ref={box}
        className={className}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <Canvas flat dpr={[1, 2]} frameloop={frameloop} camera={CAMERA} gl={GL} scene={SCENE}>
          <Lights />
          <Framed>
            <Row>{children}</Row>
          </Framed>
        </Canvas>
      </div>
    </Boundary>
  );
}
