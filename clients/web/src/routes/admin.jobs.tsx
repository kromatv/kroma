import { JobsScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/jobs')({
  component: JobsScreen,
});
