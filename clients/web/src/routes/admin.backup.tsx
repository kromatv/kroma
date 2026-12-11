import { BackupScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/backup')({
  component: BackupScreen,
});
