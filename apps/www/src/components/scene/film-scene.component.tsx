import type { ComponentType } from 'react';
import { Reel } from '#site/components/cinema/reel.component';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import { Still } from '#site/components/scene/still.component';

type Playing = ReturnType<typeof useReel>;

/** What a live scene with a film in it is given. `begin` starts the film, and what it gives back
 *  is called when the scene is gone. */
export type SceneFilm = Pick<Playing, 'begin' | 'isPlaying' | 'scene'> & { film: HTMLVideoElement };

export interface FilmSceneProps {
  /** The name of its still picture, and with `-scene` the class that gives it its size. */
  name: string;
  /** The film of the page that it plays. */
  reel: Playing;
  /** The second its film starts from. */
  from: number;
  /** The live scene. It is there once there is a film to put on its screens. */
  live: ComponentType<SceneFilm>;
}

/** Room for a live 3D scene in which something plays a film. */
export function FilmScene({ name, reel, from, live: Live }: Readonly<FilmSceneProps>) {
  const { film, setFilm, begin, isPlaying, scene } = reel;
  return (
    <>
      <Reel ref={setFilm} from={from} />
      <SceneView className={`${name}-scene`} picture={<Still of={name} />}>
        {film && <Live film={film} begin={begin} isPlaying={isPlaying} scene={scene} />}
      </SceneView>
    </>
  );
}
