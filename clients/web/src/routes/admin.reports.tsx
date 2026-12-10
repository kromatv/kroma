import { ReportsScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/reports')({
  component: ReportsScreen,
});
