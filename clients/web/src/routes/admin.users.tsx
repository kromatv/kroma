import { createFileRoute } from '@tanstack/react-router';
import { UsersScreen } from '@kromatv/admin';

export const Route = createFileRoute('/admin/users')({
  component: UsersScreen,
});
