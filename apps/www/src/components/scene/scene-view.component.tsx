import { useHydrated } from '@tanstack/react-router';
import { type ReactNode, Suspense, useEffect } from 'react';
import { FallbackBoundary } from '#site/components/fallback-boundary';
import { type SceneRoom, SceneRoomContext } from '#site/components/scene/scene-room.context';
import { useSceneRoom } from '#site/components/scene/use-scene-room.hook';
import { drawsMotion } from '#site/lib/device';
import { useNear } from '#site/lib/use-near.hook';

export interface SceneViewProps {
  /** Drawn until the live scene is there, for a reader who asked for less motion, and on a device
   *  that cannot draw it: a picture of the same thing. */
  picture: ReactNode;
  /** What a reader who hears the page is told. Left out, the scene is decoration. */
  label?: string;
  className?: string;
  /** The live scene, in a chunk of its own. */
  children: ReactNode;
}

function Live({ room, children }: Readonly<{ room: SceneRoom; children: ReactNode }>) {
  useEffect(() => room.close, [room]);
  return (
    <FallbackBoundary fallback={null}>
      <SceneRoomContext value={room}>
        <Suspense fallback={null}>{children}</Suspense>
      </SceneRoomContext>
    </FallbackBoundary>
  );
}

/** Room for a live 3D scene. What it needs is fetched once the reader comes near it, and given
 *  back once they are far away. */
export function SceneView({ picture, label, className = '', children }: Readonly<SceneViewProps>) {
  const { target, isNear } = useNear<HTMLDivElement>();
  const { room, isOpen, lost, canTry } = useSceneRoom();
  const live = useHydrated() && isNear && canTry && drawsMotion();
  return (
    <div
      ref={target}
      className={`scene-view ${className}`.trimEnd()}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <div className={isOpen ? 'scene-picture scene-picture-gone' : 'scene-picture'}>{picture}</div>
      {live && (
        <Live key={lost} room={room}>
          {children}
        </Live>
      )}
    </div>
  );
}
