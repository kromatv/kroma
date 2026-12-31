import { I18nProvider } from '@kromatv/ui';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import { KIT_FONTS } from '@kromatv/ui/fonts';
import { configureKit, FocusScope, KitProvider, TvStage } from '@kromatv/ui/kit';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import { TvDeviceSettings } from '#tv/features/accounts/tv-device-settings.component';
import { LauncherProvider } from '#tv/shared/launcher/launcher';
import { TvNavProvider } from '#tv/shared/navigation/router';
import { nativeLauncher } from './lib/native-launcher';

const KIT = configureKit({
  image: expoImageBackend,
  ground: 'dark',
  formFactor: 'tv',
  remote: true,
});

export function App() {
  useKeepAwake();
  const [loaded, failed] = useFonts(KIT_FONTS);
  if (!loaded && !failed) {
    return null;
  }
  return (
    <KitProvider config={KIT}>
      <I18nProvider locale="en">
        <TvStage>
          <LauncherProvider value={nativeLauncher}>
            <TvNavProvider screens={{} as never}>
              <FocusScope>
                <TvDeviceSettings />
              </FocusScope>
            </TvNavProvider>
          </LauncherProvider>
        </TvStage>
      </I18nProvider>
    </KitProvider>
  );
}
