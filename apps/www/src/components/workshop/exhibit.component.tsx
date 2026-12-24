import { useHydrated } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { SceneView } from '#site/components/scene/scene-view.component';
import { Still } from '#site/components/scene/still.component';
import { Shown } from '#site/components/workshop/shown.component';
import { drawsMotion } from '#site/lib/device';

export interface ExhibitProps {
  /** The name of its still picture, in `src/assets/home`. */
  still: string;
  /** What a reader who hears the page is told it shows. */
  label: string;
  caption: string;
  /** What the reader moves. They are gone where there is only the still picture. */
  controls?: ReactNode;
  /** The live scene, in a chunk of its own. */
  children: ReactNode;
}

/** A live 3D scene in an article, wider than its text, with what the reader changes in it. */
export function Exhibit({ still, label, caption, controls, children }: Readonly<ExhibitProps>) {
  const isStill = useHydrated() && !drawsMotion();
  return (
    <Shown caption={caption}>
      <SceneView className="exhibit-scene" label={label} picture={<Still of={still} />}>
        {children}
      </SceneView>
      {isStill || !controls ? null : <div className="exhibit-controls">{controls}</div>}
    </Shown>
  );
}
