import { StorageScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/storage')({
  component: StorageScreen,
});
