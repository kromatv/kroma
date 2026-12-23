import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, Suspense, use, useEffect, useReducer, useRef, useState } from 'react';
import { PerspectiveCamera, type Vector3 } from 'three';
import { Opening } from '#site/components/scene/opening.component';
import { Pulse } from '#site/components/scene/pulse.component';
import { SceneRoomContext } from '#site/components/scene/scene-room.context';
import { SeenContext } from '#site/components/scene/seen.context';
import { ABOVE_THE_FLOOR } from '#site/lib/scene/layers';
import { useOnScreen } from '#site/lib/use-on-screen.hook';

/** Where the camera stands, and what it looks at. */
export interface View {
  from: Vector3;
  at: Vector3;
}

export interface SceneCanvasProps {
  /** Degrees, from the bottom of the picture to its top. */
  fieldOfView: number;
  /** Asked at every frame, for a picture this wide for its height. */
  view: (aspect: number, seconds: number) => View;
  /** What lights it. It is there before what the scene has to fetch. */
  lights?: ReactNode;
  /** Whether the reader stopped it. */
  isHeld?: boolean;
  children: ReactNode;
}

const GL = { alpha: true, antialias: true, powerPreference: 'high-performance' } as const;

/** The light comes from the lamps, and the room only shines on what is polished. */
const SCENE = { environmentIntensity: 0.38 };

/** Off the screen a canvas has next to no pixels, which gives back most of what a scene takes. */
const ASLEEP = 0.02;

const RESIZE = { scroll: false, debounce: 0 };

/** Nothing stands closer to the camera than this share of the way to what it looks at. The closer
 *  it could be, the less a camera can tell a screen from the glass a millimetre behind it. */
const CLOSEST = 0.1;

function Camera({ view }: Readonly<Pick<SceneCanvasProps, 'view'>>) {
  useFrame(({ camera, size }, seconds) => {
    const { from, at } = view(size.width / size.height, seconds);
    camera.layers.enable(ABOVE_THE_FLOOR);
    camera.position.copy(from);
    camera.lookAt(at);
    if (camera instanceof PerspectiveCamera) {
      camera.near = CLOSEST * from.distanceTo(at);
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

/** A browser takes a canvas back when there are too many, or while the page is out of sight. */
function Loss() {
  const canvas = useThree(({ gl }) => gl.domElement);
  const { lose } = use(SceneRoomContext);
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', lose);
    return () => canvas.removeEventListener('webglcontextlost', lose);
  }, [canvas, lose]);
  return null;
}

interface Watched {
  isOnScreen: boolean;
  isHeld: boolean;
}

function useOpening({ isOnScreen, isHeld }: Watched) {
  const room = use(SceneRoomContext);
  const [isReady, onReady] = useReducer(() => true, false);
  const [isOpen, onOpen] = useReducer(() => true, false);
  useEffect(() => {
    if (isOpen) {
      room.open();
    }
  }, [isOpen, room]);
  const isRunning = isReady && (!isOpen || (isOnScreen && !isHeld));
  return { isOpen, opening: { onReady, onOpen }, pulse: { isOpen, isRunning } };
}

type SeenProps = Pick<SceneCanvasProps, 'view' | 'lights' | 'children'> &
  Pick<ReturnType<typeof useOpening>, 'opening'>;

function Seen({ view, lights, opening, children }: Readonly<SeenProps>) {
  return (
    <>
      <Camera view={view} />
      <Loss />
      {lights}
      <Suspense fallback={null}>
        {children}
        <Opening {...opening} />
      </Suspense>
    </>
  );
}

/** The canvas of a live scene. It draws nothing off the screen, and less sharply on a device that
 *  is too slow for it. */
export function SceneCanvas({ fieldOfView, isHeld = false, ...seen }: Readonly<SceneCanvasProps>) {
  const box = useRef<HTMLDivElement>(null);
  const isOnScreen = useOnScreen(box);
  const { isOpen, opening, pulse } = useOpening({ isOnScreen, isHeld });
  const [sharpness, setSharpness] = useState(1);
  const [camera] = useState({ fov: fieldOfView, far: 100 });
  return (
    <div ref={box} className={isOpen ? 'scene-live scene-live-open' : 'scene-live'}>
      <Canvas
        flat
        dpr={isOnScreen ? sharpness : ASLEEP}
        frameloop={isOpen && isOnScreen && isHeld ? 'demand' : 'never'}
        camera={camera}
        gl={GL}
        resize={RESIZE}
        scene={SCENE}
      >
        <SeenContext value={isOnScreen}>
          <Pulse {...pulse} onSharpness={setSharpness} />
          <Seen {...seen} opening={opening} />
        </SeenContext>
      </Canvas>
    </div>
  );
}
