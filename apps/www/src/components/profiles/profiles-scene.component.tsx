import { lazy } from 'react';
import { LiveScene } from '#site/components/scene/live-scene.component';

const LiveProfiles = lazy(() =>
  import('#site/components/profiles/live-profiles.component').then((mod) => ({
    default: mod.LiveProfiles,
  })),
);

/** The people of one home, each with the film they are on. */
export function ProfilesScene() {
  return <LiveScene name="profiles" live={LiveProfiles} />;
}
