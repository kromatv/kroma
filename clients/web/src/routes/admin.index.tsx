import { DashboardScreen, SetupChecklist, type SetupLineTarget } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';
import { setupAddress } from '#web/shared/lib/setup/setup-state';

export const Route = createFileRoute('/admin/')({
  component: AdminDashboard,
});

const setupStep: SetupLineTarget = (line, setup) => ({
  to: '/setup',
  search: setupAddress(setup, line),
});

function AdminDashboard() {
  return <DashboardScreen notice={<SetupChecklist lineTarget={setupStep} />} />;
}
