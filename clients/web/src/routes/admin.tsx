import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AdminGate } from '#web/features/admin/admin-gate.component';

export const Route = createFileRoute('/admin')({ component: AdminRoute });

function AdminRoute() {
  return (
    <AdminGate>
      <Outlet />
    </AdminGate>
  );
}
