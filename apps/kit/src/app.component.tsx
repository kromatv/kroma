import { KIT_FONTS } from '@kromatv/ui/fonts';
import { OverlayHost, ThemeProvider, TvStage } from '@kromatv/ui/kit';
import { colors } from '@kromatv/ui/tokens';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import type { ReactNode } from 'react';
import { LogBox, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBenchLink } from './bench/bench-link.hook';
import { DeviceBench } from './bench/device-bench.component';
import { Kit } from './config.component';
import { STORIES } from './stories';

LogBox.ignoreAllLogs(true);

function Stage({ children }: Readonly<{ children: ReactNode }>) {
  // Inside the stage: a dialog is authored on the same 1920 canvas.
  const hosted = <OverlayHost>{children}</OverlayHost>;
  return Platform.isTV ? <TvStage>{hosted}</TvStage> : <SafeFrame>{hosted}</SafeFrame>;
}

// Insets, not <SafeAreaView>: a phone on its side has a notch left and right.
function SafeFrame({ children }: Readonly<{ children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.frame,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function App() {
  useKeepAwake();
  const [fontsLoaded, fontError] = useFonts(KIT_FONTS);
  const bench = useBenchLink();
  const ready = (fontsLoaded || fontError !== null) && bench !== undefined;
  return (
    // Around the font gate: the provider measures on mount, and inside it the first frame would
    // have no insets.
    <SafeAreaProvider style={styles.frame}>
      {ready ? (
        <ThemeProvider>
          <Stage>{bench ? <DeviceBench link={bench} stories={STORIES} /> : <Kit />}</Stage>
        </ThemeProvider>
      ) : null}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.bg },
});
