import type { DecoderFrameLimits, LanDiscoveryBridge } from '@kromatv/core';
import { useDeviceStore } from '@kromatv/ui/device-store';
import {
  Box,
  configureKit,
  KitProvider,
  OverlayHost,
  PerfProvider,
  Spinner,
  Toaster,
  useKidsLook,
  useStyleScope,
} from '@kromatv/ui/kit';

import { type ReactNode, useMemo, useState } from 'react';
import { canExitOnBack, exitOnBack } from '#tv/shared/device/app-quit';
import { BrandIntro } from '#tv/app/brand-intro.component';
import { CompatBanner } from '#tv/app/compat-banner.component';
import { ClientOutdatedScreen } from '#tv/app/client-outdated-screen.component';
import { type DeviceNameSource, useDeviceName } from '#tv/shared/device/device-name';
import type { WakeHintSource } from '#tv/features/cast/wake-hint';
import { createEnginePref, EnginePrefProvider } from '#tv/shared/settings/engine-pref';
import { type LauncherBackend, LauncherProvider } from '#tv/shared/launcher/launcher';
import { AuthProvider, useAuth } from '#tv/shared/providers/auth';
import { ConnectionProvider, useConnection } from '#tv/shared/providers/connection';
import { ContinueProvider } from '#tv/shared/providers/continue';
import { computeEnv, EnvProvider, type TvEnvOverrides } from '#tv/shared/providers/env';
import { LocaleProvider } from '#tv/shared/providers/locale.component';
import { PlaybackCapabilitiesProvider } from '#tv/shared/providers/playback-capabilities';
import type { SessionAhead } from '#tv/shared/providers/session-ahead';
import { RecommendProvider } from '#tv/shared/providers/recommend';
import { ServerOwnerProvider } from '#tv/shared/providers/server-owner';
import { TitleClipsProvider } from '#tv/shared/providers/title-clips.component';
import { TitleMarksProvider } from '#tv/shared/providers/title-marks.component';
import { RouteCrashBoundary } from '#tv/app/route-crash-boundary.component';
import { TvClientProvider, TvNavProvider, TvOutlet } from '#tv/shared/navigation/router';
import { SCREENS } from '#tv/app/screens';
import {
  createSearchRequests,
  type SearchRequests,
  SearchRequestsProvider,
} from '#tv/shared/search/search-request';
import { type SearchShell, SearchShellProvider } from '#tv/shared/search/search-shell';
import type { ServerBrowse } from '#tv/app/server-browse';
import { ARTWORK_SCALE, ArtworkPrefProvider, createArtworkPref } from '#tv/shared/settings/store';
import { useAppReady, useHasScreen } from '#tv/app/use-app-ready.hook';
import { useCatalogue } from '#tv/app/use-catalogue.hook';
import { useFlagsRefresh } from '#tv/app/use-flags-refresh.hook';
import { useOwnerRoad } from '#tv/app/use-owner-road.hook';
import { useRouteGuards } from '#tv/app/use-route-guards.hook';
import { useScreenResponder } from '#tv/app/use-screen-responder.hook';
import type { HomeRequest } from '#tv/shared/home-reach/lan-responder';
import { HomeConsentProvider, useHomeReach } from '#tv/shared/home-reach/use-home-reach.hook';
import {
  UrgentNoticesProvider,
  useUrgentNoticeFeed,
} from '#tv/shared/notifications/use-urgent-notices.hook';
import { type VoiceSearchBackend, VoiceSearchProvider } from '#tv/shared/search/voice-search';
import { HandoffBeaconProvider } from '#tv/features/accounts/handoff-beacon-provider.component';
import { CastReceiverProvider } from '#tv/features/cast/cast-receiver-provider.component';
import { BROWSE_CHROME } from '#tv/features/catalog/home/chrome';
import type { PlaybackPlatform } from '#tv/features/playback/player/playback-backend';
import { createDeviceIdentity } from '#tv/shared/device/device-identity';
import { FilmAheadProvider } from '#tv/shared/playback/film-ahead.component';
import type { DeepLinks } from '#tv/shared/preview';
import { AUTH_BACKDROP } from '#tv/shared/ui';
import {
  createDevicePreferences,
  DevicePreferencesProvider,
} from '#tv/shared/settings/device-preferences';

export interface TvAppProps {
  /** The player screen and the engines behind it, from the shell. */
  playback: PlaybackPlatform;
  searchRequests?: SearchRequests;
  deepLinks?: DeepLinks;
  decoderFrameLimits?: DecoderFrameLimits;
  /** Whether this set opens AV1 files. A shell that leaves it out has the
   * browser it runs in answer. */
  playsAv1Files?: boolean;
  platform?: string;
  capabilities?: TvEnvOverrides;
  voiceSearch?: VoiceSearchBackend | null;
  searchShell?: SearchShell | null;
  launcher?: LauncherBackend | null;
  serverBrowse?: ServerBrowse | null;
  /** This television's DNS-SD stack, when the shell has one. Passed down rather
   * than registered in a module: a capability read deep in the tree through a
   * module-level `let` is one bundling accident away from being silently null,
   * and silently null here means the television never announces itself on the
   * link and nothing anywhere says so. */
  lan?: LanDiscoveryBridge;
  /** What this set calls itself, when its platform will say. Passed down for
   * the same reason as `lan`, and for a second one: the buses that answer at
   * all answer late, so the name has to be something the tree can re-read, and
   * a module-level `let` is not. */
  deviceName?: DeviceNameSource;
  /** What this set can say about reaching itself while it is on (its hardware
   * address, its address on the network, its own app id), so it can be brought
   * back once it is off. A shell that cannot read any of it leaves this out. */
  wake?: WakeHintSource;
  /** How this set makes a request to a device of its home for a module, when
   * its shell can. Without it no module lists this television. */
  homeRequest?: HomeRequest | null;
  /** What `openKeptSession` gave the shell before it drew the app. Left out, the kept session is
   * opened once the app is drawn. */
  sessionAhead?: SessionAhead;
}

const TV_KIT = configureKit({ formFactor: 'tv', remote: true });

const LAYERS = [BROWSE_CHROME, AUTH_BACKDROP] as const;

const TOAST_INSET = { x: 64, y: 132 } as const;

function CompatGate({ children }: Readonly<{ children: ReactNode }>) {
  const { compat } = useConnection();
  return compat === 'client-outdated' ? <ClientOutdatedScreen /> : children;
}

export function TvApp({
  platform = 'TV',
  capabilities,
  voiceSearch = null,
  searchShell = null,
  launcher = null,
  serverBrowse,
  searchRequests: suppliedSearchRequests,
  deepLinks,
  decoderFrameLimits,
  playsAv1Files,
  lan,
  deviceName,
  wake,
  homeRequest,
  sessionAhead,
  playback,
}: Readonly<TvAppProps>) {
  const storage = useDeviceStore();
  const inheritedTheme = useStyleScope().theme;
  const [devicePreferences] = useState(() => createDevicePreferences(storage));
  const [artworkPref] = useState(() => createArtworkPref(storage));
  const artworkScale = () => ARTWORK_SCALE[artworkPref.get()];
  const catalogue = useCatalogue(platform, serverBrowse ?? undefined, deepLinks, artworkScale);
  const { connection, client, activeServerUrl, setActiveServer, setSignedIn } = catalogue;
  const { events, openLink, isDrawn, setIsDrawn } = catalogue;
  const kitConfig = useMemo(
    () => ({
      ...TV_KIT,
      ground: inheritedTheme ? undefined : ('dark' as const),
      pointerShowsFocus: computeEnv(platform, capabilities).mousePointer,
    }),
    [inheritedTheme, platform, capabilities],
  );
  const [enginePref] = useState(() => createEnginePref(storage));
  const [identity] = useState(() => createDeviceIdentity(storage));
  const [ownedSearchRequests] = useState(createSearchRequests);
  const searchRequests = suppliedSearchRequests ?? ownedSearchRequests;
  const name = useDeviceName(deviceName, platform);
  useScreenResponder(events, { screenId: identity(), name, platform });
  const homeConsent = useHomeReach(events, homeRequest, client);
  const urgentNotices = useUrgentNoticeFeed(events, client, openLink);
  const screens = { ...SCREENS, player: playback.Player, trailer: playback.Trailer };

  return (
    <DevicePreferencesProvider value={devicePreferences}>
      <ArtworkPrefProvider value={artworkPref}>
        <EnginePrefProvider value={enginePref}>
          <KitProvider config={kitConfig}>
            <PlaybackCapabilitiesProvider limits={decoderFrameLimits} av1={playsAv1Files}>
              <SearchRequestsProvider value={searchRequests}>
                <PerfProvider debug>
                  <LauncherProvider value={launcher}>
                    <VoiceSearchProvider value={voiceSearch}>
                      <SearchShellProvider value={searchShell}>
                        <EnvProvider platform={platform} overrides={capabilities}>
                          <TvNavProvider
                            screens={screens}
                            chrome={LAYERS}
                            onExit={canExitOnBack() ? exitOnBack : undefined}
                          >
                            <ConnectionProvider value={connection}>
                              <TvClientProvider client={client}>
                                <AuthProvider
                                  client={client}
                                  activeServerUrl={activeServerUrl}
                                  setActiveServer={setActiveServer}
                                  sessionAhead={sessionAhead}
                                  onSignedInChange={setSignedIn}
                                >
                                  <LocaleProvider client={client}>
                                    <RouteCrashBoundary client={client} platform={platform}>
                                      <CompatBanner />
                                      <CompatGate>
                                        <ContinueProvider>
                                          <RecommendProvider>
                                            <TitleMarksProvider>
                                              {/* Above the router: a television is castable from
                                                  its home screen too. */}
                                              <CastReceiverProvider
                                                client={client}
                                                lan={lan}
                                                wake={wake}
                                                name={name}
                                                identity={identity}
                                              >
                                                {/* Above the router: the beacon is up on every gate
                                                    screen. */}
                                                <HandoffBeaconProvider
                                                  client={client}
                                                  lan={lan}
                                                  name={name}
                                                  identity={identity}
                                                >
                                                  {/* A television's remote never reaches React
                                                      Native's <Modal> (see @kromatv/ui
                                                      lib/overlay-host). */}
                                                  <OverlayHost>
                                                    <ServerOwnerProvider client={client}>
                                                      <HomeConsentProvider value={homeConsent}>
                                                        <UrgentNoticesProvider
                                                          value={urgentNotices}
                                                        >
                                                          <FilmAheadProvider value={playback}>
                                                            <TitleClipsProvider>
                                                              <TvRouterGuard
                                                                onReady={() => setIsDrawn(true)}
                                                              />
                                                            </TitleClipsProvider>
                                                          </FilmAheadProvider>
                                                        </UrgentNoticesProvider>
                                                      </HomeConsentProvider>
                                                    </ServerOwnerProvider>
                                                    <Toaster
                                                      size="tv"
                                                      position="top-end"
                                                      inset={TOAST_INSET}
                                                    />
                                                  </OverlayHost>
                                                </HandoffBeaconProvider>
                                              </CastReceiverProvider>
                                            </TitleMarksProvider>
                                          </RecommendProvider>
                                        </ContinueProvider>
                                      </CompatGate>
                                    </RouteCrashBoundary>
                                  </LocaleProvider>
                                </AuthProvider>
                              </TvClientProvider>
                            </ConnectionProvider>
                          </TvNavProvider>
                          <BrandIntro isAppReady={isDrawn} compat={connection.compat} />
                        </EnvProvider>
                      </SearchShellProvider>
                    </VoiceSearchProvider>
                  </LauncherProvider>
                </PerfProvider>
              </SearchRequestsProvider>
            </PlaybackCapabilitiesProvider>
          </KitProvider>
        </EnginePrefProvider>
      </ArtworkPrefProvider>
    </DevicePreferencesProvider>
  );
}

function TvRouterGuard({ onReady }: Readonly<{ onReady: () => void }>) {
  const { user } = useAuth();
  useOwnerRoad();
  useKidsLook(user);
  useFlagsRefresh();
  useRouteGuards();
  useAppReady(onReady);
  if (useHasScreen()) {
    return <TvOutlet />;
  }
  return (
    <Box fill center>
      <Spinner size={56} />
    </Box>
  );
}
