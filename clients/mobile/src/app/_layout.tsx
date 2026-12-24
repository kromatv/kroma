import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { configureKit, KitProvider, ThemeProvider } from '@kromatv/ui/kit';
import { expoGlass } from '@kromatv/ui/expo-glass';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import { BlurView } from 'expo-blur';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootStack } from '#mobile/components/root-stack.component';
import { useLab } from '#mobile/lib/lab';
import { MOBILE, MOBILE_LIGHT } from '#mobile/lib/theme';

export default function RootLayout() {
  const [config] = useState(() =>
    configureKit({
      formFactor: 'phone',
      image: expoImageBackend,
      frost: BlurView,
      glass: expoGlass,
    }),
  );
  const [look = ''] = useLab().split(':');
  const light = look.includes('light');
  const theme = light ? MOBILE_LIGHT : MOBILE;
  useEffect(() => Appearance.setColorScheme(light ? 'light' : 'dark'), [light]);
  return (
    <KitProvider config={config}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <StatusBar style={look.includes('light') ? 'dark' : 'light'} />
        <BottomSheetModalProvider>
          {look.startsWith('before') ? (
            <ThemeProvider theme={theme}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: theme.colors.bg },
                  animation: 'fade',
                }}
              />
            </ThemeProvider>
          ) : (
            <RootStack theme={theme} orientation="portrait" />
          )}
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </KitProvider>
  );
}
