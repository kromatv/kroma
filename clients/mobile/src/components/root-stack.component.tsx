import { type Theme, ThemeProvider } from '@kromatv/ui/kit';
import {
  type NativeStackNavigationOptions,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import { useLab } from '#mobile/lib/lab.hook';
import { navigationTheme } from '#mobile/lib/navigation-theme';

interface RootStackProps {
  theme: Theme;
  orientation: NativeStackNavigationOptions['orientation'];
}

/** The app's outermost navigator. The pages and every navigator inside it
 *  stand on `theme`, and a new theme draws them again. */
export function RootStack({ theme, orientation }: Readonly<RootStackProps>) {
  useLab();
  return (
    <ThemeProvider theme={theme}>
      <NavigationThemeProvider value={navigationTheme(theme)}>
        <Stack screenOptions={{ headerShown: false, animation: 'fade', orientation }} />
      </NavigationThemeProvider>
    </ThemeProvider>
  );
}
