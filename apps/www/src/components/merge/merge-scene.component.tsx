import { lazy } from 'react';
import { LiveScene } from '#site/components/scene/live-scene.component';
import { m } from '#site/paraglide/messages';

const LiveMerge = lazy(() =>
  import('#site/components/merge/live-merge.component').then((mod) => ({ default: mod.LiveMerge })),
);

/** Seven programs that become one. */
export function MergeScene() {
  return <LiveScene name="merge" label={m.home_one_container_scene()} live={LiveMerge} />;
}
