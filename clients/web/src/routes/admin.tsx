import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useConsoleAtHand } from '#web/app/use-pages-at-hand.hook';
import { AdminGate } from '#web/features/admin/admin-gate.component';

export const Route = createFileRoute('/admin')({
  beforeLoad: ({ context: { runtime }, location }) => {
    runtime.asks.askFor(location.pathname);
  },
  component: AdminRoute,
});

function AdminRoute() {
  useConsoleAtHand();
  return (
    <AdminGate>
      <Outlet />
    </AdminGate>
  );
}
