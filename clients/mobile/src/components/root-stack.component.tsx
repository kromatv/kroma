import { onPaper, type Theme, ThemeProvider } from '@kromatv/ui/kit';
import {
  type NativeStackNavigationOptions,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { navigationTheme } from '#mobile/lib/navigation-theme';

interface RootStackProps {
  theme: Theme;
  orientation: NativeStackNavigationOptions['orientation'];
}

/** The app's outermost navigator. The pages, every navigator inside it and
 *  the phone's status bar stand on `theme`, and a new theme draws them again. */
export function RootStack({ theme, orientation }: Readonly<RootStackProps>) {
  return (
    <ThemeProvider theme={theme}>
      <NavigationThemeProvider value={navigationTheme(theme)}>
        <StatusBar style={onPaper(theme) ? 'dark' : 'light'} />
        <Stack screenOptions={{ headerShown: false, animation: 'fade', orientation }} />
      </NavigationThemeProvider>
    </ThemeProvider>
  );
}
