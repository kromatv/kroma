import { DashboardScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';
import { SetupChecklist } from '#web/features/admin/setup-checklist.component';

export const Route = createFileRoute('/admin/')({
  component: AdminDashboard,
});

function AdminDashboard() {
  return <DashboardScreen notice={<SetupChecklist />} />;
}
