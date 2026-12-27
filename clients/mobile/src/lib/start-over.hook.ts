import { type Href, useNavigation, useRouter } from 'expo-router';
import type { NavigationProp, ParamListBase } from 'expo-router/react-navigation';

/** Goes to a screen with nothing behind it, so that Back never leads to the
 *  session or the sign-in it takes over from. */
export function useStartOver(): (href: Href) => void {
  const router = useRouter();
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  return (href) => {
    const state = navigation.getState();
    if (state) {
      navigation.reset({ ...state, index: 0, routes: state.routes.slice(-1) });
    }
    router.replace(href);
  };
}
