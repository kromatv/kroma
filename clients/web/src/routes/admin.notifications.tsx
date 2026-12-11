import { NotificationsScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/notifications')({
  component: NotificationsScreen,
});
