import type { NativeStackNavigationOptions } from 'expo-router';

interface StackScreenProps {
  options: NativeStackNavigationOptions;
}

const BAR = { canGoBack: true };

function Screen({ options }: Readonly<StackScreenProps>) {
  const { title = '', headerTitle, headerRight } = options;
  return (
    <header>
      <p>{typeof headerTitle === 'function' ? headerTitle({ children: title }) : title}</p>
      {headerRight?.(BAR)}
    </header>
  );
}

/** `Stack` of `expo-router`, as a page speaks to it: the bar over the page is
 *  drawn in its place, with its title and the page's own action. */
export const stackStub = { Screen };
