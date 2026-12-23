import { WallCanvas } from '#site/components/scene/wall-canvas.component';
import { Name } from '#site/components/sign/name.component';
import { Ring } from '#site/components/sign/ring.component';
import { SignWall } from '#site/components/sign/sign-wall.component';
import { SIGN } from '#site/lib/wall/view';

/** The name of KROMA on the wall of a cinema, lit from behind in the colours of its ring. */
export function LiveSign() {
  return (
    <WallCanvas frame={SIGN}>
      <SignWall />
      <Name />
      <Ring />
    </WallCanvas>
  );
}
