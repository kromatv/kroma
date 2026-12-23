import { lazy } from 'react';
import { Still } from '#site/components/scene/still.component';
import { SceneView } from '#site/components/scene/scene-view.component';
import { m } from '#site/paraglide/messages';

const LiveSign = lazy(() =>
  import('#site/components/sign/live-sign.component').then((mod) => ({ default: mod.LiveSign })),
);

/** The name of KROMA, as large as its section. */
export function SignScene() {
  return (
    <SceneView
      className="sign-scene"
      label={m.home_hero_logo_alt()}
      picture={<Still of="sign" isFirst />}
    >
      <LiveSign />
    </SceneView>
  );
}
