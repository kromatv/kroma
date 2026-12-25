import type { DeviceStore } from '@kromatv/ui/device-store';

import {
  createDeepLinks,
  createSearchRequests,
  type DeviceNameSource,
  TvApp,
  type WakeHintSource,
} from '@kromatv/tv';
import { nativePlayback } from '@kromatv/tv/native-playback';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import { KIT_FONTS } from '@kromatv/ui/fonts';
import { configureKit, KitProvider, TvStage } from '@kromatv/ui/kit';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import { LogBox, Platform } from 'react-native';

LogBox.ignoreAllLogs(true);

import { lanBeacon } from '@kromatv/lan-beacon';
import { pinnedRequest } from '@kromatv/lan-reach';
import { useEffect, useState } from 'react';
import { decoderFrameLimits, localAddress } from '../modules/device-hardware';
import { browseForServers } from '../modules/server-discovery';
import { playsAv1Files } from './lib/av1-files';
import { startLauncherLinks } from './lib/launcher-links';
import { nativeCall } from './lib/native-call';
import { nativeLauncher } from './lib/native-launcher';
import { nativeSearchShell } from './lib/native-search';
import { startSiriSearch } from './lib/siri-search';
import { hydrateSessionStorage } from './lib/storage';
import { nativeVoiceSearch, useVoiceKey } from './lib/voice-search.hook';
import { nativeWakeHint } from './wake-hint';

// On tvOS this is the model ("Apple TV") until Apple grants the user-assigned-device-name
// entitlement.
const DEVICE_NAME: DeviceNameSource = { get: () => Device.deviceName };
const WAKE_HINT: WakeHintSource = () =>
  Promise.resolve(nativeWakeHint({ expoConfig: Constants.expoConfig, address: localAddress() }));
const HOME_REQUEST = pinnedRequest();
const PLAYBACK = nativePlayback(nativeCall);
const PLAYS_AV1_FILES = playsAv1Files();
// Android gets no blur target: expo-blur samples the wrong region through the stage's scale, at 21
// fps, so it draws the tint. tvOS blurs on the GPU.
const NATIVE_KIT = configureKit({ image: expoImageBackend, frost: BlurView, ground: 'dark' });

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'AppleTV',
  tizen: 'Tizen',
  webos: 'webOS',
};

export function App() {
  const [frameLimits] = useState(decoderFrameLimits);
  const [deepLinks] = useState(createDeepLinks);
  const [searchRequests] = useState(createSearchRequests);
  useVoiceKey(searchRequests.requestListening);
  // Nobody touches a television during a film, so nothing else keeps it awake.
  useKeepAwake();
  // The session seeds the first render: one that arrives later shows a profile picker first.
  const [deviceStore, setDeviceStore] = useState<DeviceStore | null>(null);
  useEffect(() => {
    let alive = true;
    void hydrateSessionStorage().then((store) => {
      if (alive) {
        setDeviceStore(store);
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  // No app may open the Siri Remote's microphone, so Siri is the voice input.
  useEffect(() => startSiriSearch(searchRequests.requestSearch), [searchRequests]);
  useEffect(() => startLauncherLinks(deepLinks.requestDeepLink), [deepLinks]);
  // Drawn on a failure too: a missing font is cosmetic, and a television that draws nothing looks
  // frozen.
  const [fontsLoaded, fontError] = useFonts(KIT_FONTS);
  if (!deviceStore) {
    return null;
  }
  if (!fontsLoaded && !fontError) {
    return null;
  }
  // No <StatusBar>: tvOS ships no native module behind it, and hiding one throws.
  return (
    <KitProvider config={{ ...NATIVE_KIT, deviceStore }}>
      <TvStage>
        <TvApp
          decoderFrameLimits={frameLimits ?? undefined}
          playsAv1Files={PLAYS_AV1_FILES}
          deepLinks={deepLinks}
          searchRequests={searchRequests}
          voiceSearch={nativeVoiceSearch}
          searchShell={nativeSearchShell}
          launcher={nativeLauncher}
          serverBrowse={browseForServers}
          platform={PLATFORM_LABELS[Platform.OS] ?? 'AndroidTV'}
          lan={lanBeacon ?? undefined}
          deviceName={DEVICE_NAME}
          wake={WAKE_HINT}
          homeRequest={HOME_REQUEST}
          playback={PLAYBACK}
        />
      </TvStage>
    </KitProvider>
  );
}
