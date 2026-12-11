import { LibrariesScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/libraries')({
  component: LibrariesScreen,
});
