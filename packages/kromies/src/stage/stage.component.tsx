import { Canvas } from '@react-three/fiber';
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  Suspense,
  useReducer,
  useRef,
} from 'react';
import { Arrival } from './arrival.component';
import { ArrivedContext } from './arrived.context';
import { Boundary } from './boundary';
import { Framed } from './framed.component';
import { FIELD_OF_VIEW } from './framing';
import { Lights } from './lights.component';
import { Row } from './row.component';
import { useFrameloop } from './use-frameloop.hook';

export interface StageProps {
  /** What a screen reader is told the picture is. Left out, the picture is decoration. */
  label?: string;
  /** Drawn until the Kromies are there, and where there is no WebGL 2: a picture of the same thing. */
  fallback?: ReactNode;
  className?: string;
  /** The <Kromie.Root>s, side by side in the order they are written. */
  children: ReactNode;
}

const CAMERA = { fov: FIELD_OF_VIEW, near: 0.1, far: 60 };

const GL = { alpha: true, antialias: true };

const SCENE = { environmentIntensity: 0.38 };

const BOX = { position: 'relative' } as const;

function faded(shown: number): CSSProperties {
  return { position: 'absolute', inset: 0, opacity: shown, transition: 'opacity 300ms' };
}

interface PictureProps {
  frameloop: ComponentProps<typeof Canvas>['frameloop'];
  shown: number;
  onArrival: () => void;
  children: ReactNode;
}

function Picture({ frameloop, shown, onArrival, children }: Readonly<PictureProps>) {
  return (
    <Canvas
      flat
      dpr={[1, 2]}
      frameloop={frameloop}
      style={faded(shown)}
      camera={CAMERA}
      gl={GL}
      scene={SCENE}
    >
      <Lights />
      <Framed>
        <Suspense fallback={null}>
          <ArrivedContext value={shown === 1}>
            <Row>{children}</Row>
          </ArrivedContext>
          {shown ? null : <Arrival onArrival={onArrival} />}
        </Suspense>
      </Framed>
    </Canvas>
  );
}

/** The one canvas that several Kromies share. It stops drawing while it is off the screen, and
 *  holds still for a reader who asked for less motion. */
export function Stage({ label, fallback = null, className, children }: Readonly<StageProps>) {
  const box = useRef<HTMLDivElement>(null);
  const frameloop = useFrameloop(box);
  const [shown, arrive] = useReducer(() => 1, 0);

  return (
    <Boundary fallback={fallback}>
      <div
        ref={box}
        className={className}
        style={BOX}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <div style={faded(1 - shown)}>{fallback}</div>
        <Picture frameloop={frameloop} shown={shown} onArrival={arrive}>
          {children}
        </Picture>
      </div>
    </Boundary>
  );
}
