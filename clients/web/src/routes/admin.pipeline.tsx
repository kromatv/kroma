import { PipelineScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/pipeline')({
  component: PipelineScreen,
});
