import { lazy } from 'react';
import { LiveScene } from '#site/components/scene/live-scene.component';

const LiveMachines = lazy(() =>
  import('#site/components/machines/live-machines.component').then((mod) => ({
    default: mod.LiveMachines,
  })),
);

/** Three machines that KROMA runs on. */
export function MachinesScene() {
  return <LiveScene name="machines" live={LiveMachines} />;
}
