import { I18nProvider as KitI18nProvider } from '@kromatv/ui';
import { expoGlass } from '@kromatv/ui/expo-glass';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import { BackButton, configureKit, KitProvider } from '@kromatv/ui/kit';
import { BlurView } from 'expo-blur';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BarTitle } from '#mobile/components/bar-title.component';
import { KitSafeInsets } from '#mobile/components/kit-safe-insets.component';
import { underBar } from '#mobile/components/under-bar-layout';
import { useKitFonts } from '#mobile/lib/kit-fonts.hook';

const EDGES = { top: 'hidden', bottom: 'automatic', left: 'automatic', right: 'automatic' } as const;

function Pages() {
  const router = useRouter();
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <Stack
      screenLayout={underBar}
      screenOptions={{
        title: '',
        headerBackButtonDisplayMode: 'minimal',
        headerTitleAlign: 'center',
        headerTitle: ({ children }) => <BarTitle>{children}</BarTitle>,
        headerShadowVisible: false,
        scrollEdgeEffects: EDGES,
        contentStyle: { backgroundColor: '#0a0a0c' },
        headerLeft: () => (
          <BackButton variant="ghost" diameter={40} hitSlop={12} label="Retour" onPress={() => router.back()} />
        ),
        unstable_headerLeftItems: () => [
          {
            type: 'button',
            label: '',
            accessibilityLabel: 'Retour',
            icon: { type: 'sfSymbol', name: 'chevron.backward' },
            onPress: () => router.back(),
          },
        ],
      }}
    />
  );
}

export default function Root() {
  const [config] = useState(() =>
    configureKit({ formFactor: 'phone', image: expoImageBackend, frost: BlurView, glass: expoGlass }),
  );
  return useKitFonts() === 'loading' ? null : (
    <KitProvider config={config}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0a0a0c' }}>
        <SafeAreaProvider>
          <KitSafeInsets>
            <KitI18nProvider locale="fr">
              <Pages />
            </KitI18nProvider>
          </KitSafeInsets>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </KitProvider>
  );
}
