import { onPaper, type Theme } from '@kromatv/ui/kit';
import { DefaultTheme, type Theme as NavigationTheme } from 'expo-router';

/** The kit's theme in the navigators' own words. A navigator paints
 *  `background` behind its pages, where it shows at the rounded corners of a
 *  page that slides, and a navigator given no theme paints it near white. */
export function navigationTheme(theme: Theme): NavigationTheme {
  const { colors } = theme;
  return {
    ...DefaultTheme,
    dark: !onPaper(theme),
    colors: {
      primary: colors.text,
      background: colors.bg,
      card: colors.surface1,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}
