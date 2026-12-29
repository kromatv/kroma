import { FeaturesScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/features')({
  component: FeaturesScreen,
});
