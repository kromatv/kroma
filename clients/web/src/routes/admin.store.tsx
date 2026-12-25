import { createFileRoute, redirect } from '@tanstack/react-router';

// Older links and bookmarks land here.
export const Route = createFileRoute('/admin/store')({
  beforeLoad: () => {
    throw redirect({ to: '/admin/modules' });
  },
});
