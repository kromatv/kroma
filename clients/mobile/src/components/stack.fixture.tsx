import type { NativeStackNavigationOptions } from 'expo-router';
import { StyleSheet } from 'react-native';

interface StackScreenProps {
  options: NativeStackNavigationOptions;
}

const BAR = { canGoBack: true };

function Screen({ options }: Readonly<StackScreenProps>) {
  const { title = '', headerTitle, headerTitleStyle, headerRight } = options;
  const { color = '' } = StyleSheet.flatten(headerTitleStyle) ?? {};
  return (
    <header>
      <p style={{ color: String(color) }}>
        {typeof headerTitle === 'function' ? headerTitle({ children: title }) : title}
      </p>
      {headerRight?.(BAR)}
    </header>
  );
}

/** `Stack` of `expo-router`, as a page speaks to it: the bar over the page is
 *  drawn in its place, with its title and the page's own action. */
export const stackStub = { Screen };
