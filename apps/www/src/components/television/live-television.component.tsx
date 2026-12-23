import { useEffect } from 'react';
import { WallCanvas } from '#site/components/scene/wall-canvas.component';
import { FilmWall } from '#site/components/television/film-wall.component';
import { Television, type TelevisionProps } from '#site/components/television/television.component';
import { TELEVISION } from '#site/lib/wall/view';

export interface LiveTelevisionProps extends TelevisionProps {
  /** Called once the television is there. What it gives back is called when it is gone. */
  begin: () => () => void;
  isHeld: boolean;
}

function Playing({ begin, ...television }: Readonly<Omit<LiveTelevisionProps, 'isHeld'>>) {
  useEffect(() => begin(), [begin]);
  return (
    <>
      <FilmWall film={television.film} />
      <Television {...television} />
    </>
  );
}

/** A television on the wall of a cinema. KROMA plays a film on it, whose colours light the wall. */
export function LiveTelevision({ isHeld, ...playing }: Readonly<LiveTelevisionProps>) {
  return (
    <WallCanvas frame={TELEVISION} isHeld={isHeld}>
      <Playing {...playing} />
    </WallCanvas>
  );
}
