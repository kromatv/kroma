import { GeneralSettingsScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/general')({
  component: GeneralSettingsScreen,
});
