import { useInboxStream } from '@kromatv/app';
import { CastProvider } from '@kromatv/ui';
import { Box, useSidebar } from '@kromatv/ui/kit';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { CatalogModalHosts } from '#web/features/catalog/modal-hosts.component';
import { AppSidebar, MobileTopbar } from '#web/app/sidebar.component';
import { usePagesAtHand } from '#web/app/use-pages-at-hand.hook';
import { NotificationPresses } from '#web/features/notifications/notification-presses.component';
import { SealPush } from '#web/features/notifications/seal-push.component';
import { PointedAhead } from '#web/features/playback/ahead/pointed-ahead.component';
import { CastBar } from '#web/features/playback/cast/cast-bar.component';
import { ResumeSetup } from '#web/features/setup/resume-setup.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { openApart } from '#web/shared/lib/connection/apart';
import { deviceInfo, isFarAway } from '@kromatv/core';
import { useRequireAuth } from '#web/shared/lib/navigation/require-auth.hook';
import { useKidsRoutes } from '#web/shared/lib/navigation/use-kids-routes.hook';
import { tvReach } from '#web/shared/lib/cast/tv-reach';
import { useWebGoogleCast } from '#web/shared/lib/cast/google-cast/use-web-google-cast.hook';
import { useViewerId } from '#web/shared/lib/providers/auth-context';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { CastPicker } from '#web/shared/ui/cast/cast-picker.component';
import { DirectOffer } from '#web/shared/ui/connection/direct-offer.component';
import { CAST_PICKER_Z } from '#web/shared/ui/page/page';

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context: { runtime: webRuntime } }) => {
    if (isAuthed()) {
      await webRuntime.ensureDrawable();
    }
  },
  loader: ({ context: { runtime: webRuntime, queryClient } }) => {
    if (isAuthed()) {
      const server = webRuntime.client.route.media();
      void isFarAway(server);
      void openApart(server);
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

function AppCast({ children }: Readonly<{ children: ReactNode }>) {
  const webRuntime = useWebRuntime();
  const googleCast = useWebGoogleCast();
  return (
    <CastProvider
      client={webRuntime.client}
      enabled
      deviceName={BROWSER_LABEL}
      reach={tvReach}
      googleCast={googleCast}
    >
      {children}
    </CastProvider>
  );
}

function AppLayout() {
  const { ready, authed } = useRequireAuth();
  useKidsRoutes();
  useInboxStream(useWebRuntime().client, useViewerId());
  usePagesAtHand();
  if (!(ready && authed)) {
    return null;
  }
  return (
    <AppCast>
      <AppSidebar>
        <MobileTopbar />
        <Outlet />
        <CatalogModalHosts />
        <AppCastBar />
        <DirectOffer />
        <ResumeSetup />
        <NotificationPresses />
        <SealPush />
        <PointedAhead />
      </AppSidebar>
      <Box z={CAST_PICKER_Z}>
        <CastPicker />
      </Box>
    </AppCast>
  );
}
