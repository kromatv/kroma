import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, Suspense, use, useEffect, useReducer, useRef, useState } from 'react';
import type { Vector3 } from 'three';
import { OpenContext } from '#site/components/scene/open.context';
import { useCanvasPace } from '#site/components/scene/use-canvas-pace.hook';
import { ABOVE_THE_FLOOR } from '#site/lib/scene/layers';
import { TIME } from '#site/lib/scene/time';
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
  /** Whether the reader stopped it. */
  isHeld?: boolean;
  children: ReactNode;
}

const GL = { alpha: true, antialias: true, powerPreference: 'high-performance' } as const;

/** The light comes from the lamps, and the room only shines on what is polished. */
const SCENE = { environmentIntensity: 0.38 };

/** Frames drawn before the scene is shown: the first ones compile what it is made of. */
const REHEARSALS = 3;

function Camera({ view }: Readonly<Pick<SceneCanvasProps, 'view'>>) {
  useFrame(({ camera, size }, seconds) => {
    const { from, at } = view(size.width / size.height, seconds);
    camera.layers.enable(ABOVE_THE_FLOOR);
    camera.position.copy(from);
    camera.lookAt(at);
  });
  return null;
}

function Clock() {
  useCanvasPace();
  useFrame((_, seconds) => {
    TIME.value += seconds;
  });
  return null;
}

function Opening({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const drawn = useRef(0);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [invalidate]);
  useFrame(() => {
    drawn.current += 1;
    if (drawn.current === REHEARSALS) {
      onOpen();
    }
  });
  return null;
}

function useOpening() {
  const tellIsOpen = use(OpenContext);
  const opening = useReducer(() => true, false);
  const [isOpen] = opening;
  useEffect(() => {
    if (isOpen) {
      tellIsOpen();
    }
  }, [isOpen, tellIsOpen]);
  return opening;
}

function frameloopOf({ isOnScreen, isHeld }: { isOnScreen: boolean; isHeld: boolean }) {
  if (!isOnScreen) {
    return 'never';
  }
  return isHeld ? 'demand' : 'always';
}

/** The canvas of a live scene. It draws nothing off the screen, and less sharply on a device that
 *  is too slow for it. */
export function SceneCanvas({
  fieldOfView,
  view,
  isHeld = false,
  children,
}: Readonly<SceneCanvasProps>) {
  const box = useRef<HTMLDivElement>(null);
  const isOnScreen = useOnScreen(box);
  const [isOpen, open] = useOpening();
  const [camera] = useState({ fov: fieldOfView, near: 0.1, far: 100 });
  return (
    <div ref={box} className={isOpen ? 'scene-live scene-live-open' : 'scene-live'}>
      <Canvas
        flat
        dpr={[1, 2]}
        frameloop={frameloopOf({ isOnScreen, isHeld })}
        camera={camera}
        gl={GL}
        scene={SCENE}
      >
        <Camera view={view} />
        <Clock />
        <Suspense fallback={null}>
          {children}
          <Opening onOpen={open} />
        </Suspense>
      </Canvas>
    </div>
  );
}
