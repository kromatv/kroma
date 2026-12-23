import { useHydrated } from '@tanstack/react-router';
import { type ReactNode, Suspense, useCallback, useState } from 'react';
import { FallbackBoundary } from '#site/components/fallback-boundary';
import { OpenContext } from '#site/components/scene/open.context';
import { useNear } from '#site/lib/use-near.hook';
import { wantsMotion } from '#site/lib/wants-motion';

export interface SceneViewProps {
  /** Drawn until the live scene is there, for a reader who asked for less motion, and where
   *  there is no WebGL 2: a picture of the same thing. */
  picture: ReactNode;
  /** What a reader who hears the page is told. Left out, the scene is decoration. */
  label?: string;
  className?: string;
  /** The live scene, in a chunk of its own. */
  children: ReactNode;
}

function Live({ onOpen, children }: Readonly<{ onOpen: () => void; children: ReactNode }>) {
  return (
    <FallbackBoundary fallback={null}>
      <OpenContext value={onOpen}>
        <Suspense fallback={null}>{children}</Suspense>
      </OpenContext>
    </FallbackBoundary>
  );
}

/** Room for a live 3D scene. What it needs is fetched once the reader comes near it, and given
 *  back once they are far away. */
export function SceneView({ picture, label, className = '', children }: Readonly<SceneViewProps>) {
  const { target, isNear } = useNear<HTMLDivElement>();
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => setIsOpen(true), []);
  const live = useHydrated() && isNear && wantsMotion();
  const still = live && isOpen ? 'scene-picture scene-picture-gone' : 'scene-picture';
  return (
    <div
      ref={target}
      className={`scene-view ${className}`.trimEnd()}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <div className={still}>{picture}</div>
      {live && <Live onOpen={open}>{children}</Live>}
    </div>
  );
}
