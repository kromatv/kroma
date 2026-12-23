import { lazy } from 'react';
import { LiveScene } from '#site/components/scene/live-scene.component';

const LiveDashboard = lazy(() =>
  import('#site/components/dashboard/live-dashboard.component').then((mod) => ({
    default: mod.LiveDashboard,
  })),
);

/** The dashboard on a laptop. */
export function DashboardScene() {
  return <LiveScene name="dashboard" live={LiveDashboard} />;
}
