import { lazy } from 'react';
import { SceneView } from '#site/components/scene/scene-view.component';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

const LiveSign = lazy(() =>
  import('#site/components/sign/live-sign.component').then((mod) => ({ default: mod.LiveSign })),
);

function Still() {
  return (
    <picture>
      <source media="(max-width: 40rem)" srcSet={picture('sign-tall')} />
      <img src={picture('sign')} alt="" fetchPriority="high" />
    </picture>
  );
}

/** The name of KROMA, as large as its section. */
export function SignScene() {
  return (
    <SceneView className="sign-scene" label={m.home_hero_logo_alt()} picture={<Still />}>
      <LiveSign />
    </SceneView>
  );
}
