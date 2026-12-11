import { ModulesScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/modules/')({
  component: ModulesScreen,
});
