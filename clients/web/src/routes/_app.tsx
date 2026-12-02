import { CastProvider } from '@kromatv/ui';
import { Box, useSidebar } from '@kromatv/ui/kit';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { CatalogModalHosts } from '#web/features/catalog/modal-hosts.component';
import { AppSidebar, MobileTopbar } from '#web/features/catalog/sidebar.component';
import { useNotificationStream } from '#web/features/notifications/use-notifications';
import { CastBar } from '#web/features/playback/cast/cast-bar.component';
import { ResumeSetup } from '#web/features/setup/resume-setup.component';
import { isAuthed } from '#web/shared/lib/api';
import { deviceInfo } from '#web/shared/lib/device';
import { useRequireAuth } from '#web/shared/lib/require-auth.hook';
import { useKidsRoutes } from '#web/shared/lib/use-kids-routes.hook';
import { tvReach } from '#web/shared/lib/tv-reach';
import { useWebRuntime } from '#web/shared/lib/web-runtime';
import { CastPicker } from '#web/shared/ui/cast-picker.component';
import { DirectOffer } from '#web/shared/ui/direct-offer.component';
import { CAST_PICKER_Z } from '#web/shared/ui/page';

export const Route = createFileRoute('/_app')({
  // Without this the loaders race the boot exchange and 401-then-retry every
  // request on each reload.
  beforeLoad: async ({ context: { runtime: webRuntime } }) => {
    if (isAuthed()) {
      await webRuntime.ensureSession();
    }
  },
  loader: ({ context: { runtime: webRuntime, queryClient } }) => {
    if (isAuthed()) {
      void queryClient.prefetchQuery(webRuntime.queries.userQueries.notifications());
    }
  },
  component: AppLayout,
});

const BROWSER_LABEL =
  typeof navigator === 'undefined' ? 'Web' : deviceInfo(navigator.userAgent, 'Web').label;

function AppCastBar() {
  const { width } = useSidebar();
  return <CastBar inset={width} />;
}

function AppLayout() {
  const webRuntime = useWebRuntime();
  const { ready, authed } = useRequireAuth();
  useKidsRoutes();
  useNotificationStream();
  if (!(ready && authed)) {
    return null;
  }
  return (
    <CastProvider client={webRuntime.client} enabled deviceName={BROWSER_LABEL} reach={tvReach}>
      <AppSidebar>
        <MobileTopbar />
        <Outlet />
        <CatalogModalHosts />
        <AppCastBar />
        <DirectOffer />
        <ResumeSetup />
      </AppSidebar>
      <Box z={CAST_PICKER_Z}>
        <CastPicker />
      </Box>
    </CastProvider>
  );
}
