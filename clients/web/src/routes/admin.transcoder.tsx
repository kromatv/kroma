import { createFileRoute } from '@tanstack/react-router';
import { TranscoderSettingsScreen } from '@kromatv/admin';

export const Route = createFileRoute('/admin/transcoder')({
  component: TranscoderSettingsScreen,
});
