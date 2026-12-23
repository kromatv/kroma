import type { ComponentType } from 'react';
import { SceneView } from '#site/components/scene/scene-view.component';
import { Still } from '#site/components/scene/still.component';

export interface LiveSceneProps {
  /** The name of its still picture, and with `-scene` the class that gives it its size. */
  name: string;
  /** What a reader who hears the page is told. Left out, the scene is decoration. */
  label?: string;
  /** The live scene, in a chunk of its own. */
  live: ComponentType;
}

/** Room for a live 3D scene that has a still picture of its own. */
export function LiveScene({ name, label, live: Live }: Readonly<LiveSceneProps>) {
  return (
    <SceneView className={`${name}-scene`} label={label} picture={<Still of={name} />}>
      <Live />
    </SceneView>
  );
}
