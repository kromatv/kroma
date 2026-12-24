import { configureKit, KitProvider, ThemeProvider } from '@kromatv/ui/kit';
import { expoGlass } from '@kromatv/ui/expo-glass';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import { BlurView } from 'expo-blur';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useLab } from '#mobile/lib/lab';
import { MOBILE, MOBILE_LIGHT } from '#mobile/lib/theme';

export default function RootLayout() {
  const [config] = useState(() =>
    configureKit({ formFactor: 'phone', image: expoImageBackend, frost: BlurView, glass: expoGlass }),
  );
  const light = useLab().includes('light');
  const theme = light ? MOBILE_LIGHT : MOBILE;
  useEffect(() => Appearance.setColorScheme(light ? 'light' : 'dark'), [light]);
  return (
    <KitProvider config={config}>
      <ThemeProvider theme={theme}>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
          <StatusBar hidden />
          <Slot />
        </GestureHandlerRootView>
      </ThemeProvider>
    </KitProvider>
  );
}
