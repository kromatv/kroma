import { BackButton, color, useTheme, useWearsGlass } from '@kromatv/ui/kit';
import { type NativeStackNavigationOptions, useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { type } from '#mobile/lib/theme';

const { fontFamily, fontSize, fontWeight } = type.section;

/** The type of a title the system draws in the bar. */
export const BAR_TITLE = { fontFamily, fontSize, fontWeight };
const EDGES: NativeStackNavigationOptions['scrollEdgeEffects'] = {
  top: 'hard',
  bottom: 'automatic',
  left: 'automatic',
  right: 'automatic',
};

interface Page {
  route: { key?: string };
  navigation: { getState: () => { routes: readonly { key: string }[] } };
}

const opensItsStack = ({ navigation, route }: Page) =>
  navigation.getState().routes[0]?.key === route.key;

interface WayBack {
  label: string;
  leave: () => void;
}

function drawnBack({ label, leave }: WayBack): NativeStackNavigationOptions {
  return {
    headerLeft: () => (
      <BackButton variant="ghost" diameter={40} hitSlop={12} label={label} onPress={leave} />
    ),
    unstable_headerLeftItems: () => [
      {
        type: 'button',
        label: '',
        accessibilityLabel: label,
        icon: { type: 'sfSymbol', name: 'chevron.backward' },
        onPress: leave,
      },
    ],
  };
}

/** The bar every page of a stack stands under: the system's own, so it stays
 *  while the page scrolls, a crisp edge under its title, and its way back opens
 *  the pages behind it on a long press. The first page of a stack, which the system gives no way back, is
 *  given one that leaves the stack. */
export function useTopBar(): (page: Page) => NativeStackNavigationOptions {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const ground = useWearsGlass()
    ? null
    : { headerStyle: { backgroundColor: color('bg', theme) }, headerShadowVisible: false };
  const back = drawnBack({ label: t('common.back'), leave: () => goBack(router) });

  return (page) => ({
    title: '',
    headerBackButtonDisplayMode: 'minimal',
    headerTitleAlign: 'center',
    headerTitleStyle: { ...BAR_TITLE, color: color('text', theme) },
    scrollEdgeEffects: EDGES,
    ...ground,
    ...(opensItsStack(page) ? back : null),
  });
}
